const fs = require('fs');
const path = require('path');

// Read auth.js to test basic local security features
const authCode = fs.readFileSync(path.resolve(__dirname, '../js/auth.js'), 'utf8');

const wrapper = `
  ${authCode}
  return { loginUser, JWT, isValidEmail };
`;

let auth;

describe('Security & Validation Integration Tests', () => {

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="loginForm"></div>
      <div id="loginAlert"></div>
      <button id="loginBtn"></button>
    `;
    window.localStorage.clear();
    window.sessionStorage.clear();
    auth = new Function(wrapper)();
  });

  // 4. Security Tests
  test('Prevents XSS Payload injections in Email fields', () => {
    const maliciousPayload = "<script>alert('xss')</script>@test.com";
    expect(auth.isValidEmail(maliciousPayload)).toBe(false);
  });

  test('Input validation correctly identifies malformed strings preventing DB injections', () => {
    // SQL Injection payload
    const sqlPayload = "admin' OR 1=1 -- -";
    const result = auth.loginUser(sqlPayload, 'password123', false);
    
    // System should cleanly reject instead of throwing syntax errors
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/No account found/);
  });

  test('JWT Tokens are tamper-evident', () => {
    // Ensuring CSRF / Session tampering fails natively
    const token = auth.JWT.sign({ sub: 'U999', role: 'admin' });
    
    // Attacker modifies payload claims
    const [header, body, sig] = token.split('.');
    const tamperedBody = btoa(JSON.stringify({ sub: 'U999', role: 'superadmin' }));
    const badToken = `${header}.${tamperedBody}.${sig}`;

    expect(auth.JWT.verify(badToken)).toBeNull();
  });

});
