const fs = require('fs');
const path = require('path');

// Read the auth.js source
const authCode = fs.readFileSync(path.resolve(__dirname, '../js/auth.js'), 'utf8');

// We wrap the raw JS into a function that returns the internal references we want to test.
// This allows testing vanilla JS without module.exports.
const wrapper = `
  ${authCode}
  return { 
    loginUser, createSession, getCurrentUser, 
    verifyPassword, hashPassword, JWT, 
    PERMISSIONS, hasPermission, mapJobRole
  };
`;

let auth;

describe('Authentication & RBAC Unit Tests', () => {
  
  beforeEach(() => {
    // Setup fresh DOM and LocalStorage for each test
    document.body.innerHTML = `
      <div id="loginForm"></div>
      <div id="loginAlert"></div>
      <button id="loginBtn"></button>
      <input id="loginIdentifier" value="" />
      <input id="loginPassword" value="" />
    `;
    window.localStorage.clear();
    window.sessionStorage.clear();

    // Re-evaluate module to reset any internal closures (like seed data initialization)
    auth = new Function(wrapper)();
  });

  // 1. JWT Simulation
  test('JWT logic correctly signs and verifies payload', () => {
    const payload = { sub: 'U999', role: 'admin' };
    const token = auth.JWT.sign(payload);
    
    expect(token).toBeDefined();
    expect(token.split('.').length).toBe(3);

    const decoded = auth.JWT.verify(token);
    expect(decoded.sub).toBe('U999');
    expect(decoded.role).toBe('admin');
    expect(decoded.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  test('JWT verification fails on invalid signature', () => {
    const payload = { sub: 'U999', role: 'admin' };
    const token = auth.JWT.sign(payload);
    const tampered = token.slice(0, -2) + 'XX';
    
    expect(auth.JWT.verify(tampered)).toBeNull();
  });

  // 2. Authentication Logic
  test('loginUser succeeds with valid seed credentials', () => {
    // The initDB() IIFE ran in wrapper. 'admin@emptrack.com' / 'Admin@123'
    const result = auth.loginUser('admin@emptrack.com', 'Admin@123', false);
    
    expect(result.success).toBe(true);
    expect(result.user.systemRole).toBe('admin');
    expect(result.requiresMFA).toBe(true);
  });

  test('loginUser fails with incorrect password', () => {
    const result = auth.loginUser('admin@emptrack.com', 'WrongPass', false);
    
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/Incorrect password/);
  });

  test('loginUser fails with unknown email', () => {
    const result = auth.loginUser('ghost@emptrack.com', 'Admin@123', false);
    
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/No account found/);
  });

  // 3. Roles and Permissions
  test('hasPermission honors RBAC matrix after session created', () => {
    // Mock user login
    const result = auth.loginUser('manager@emptrack.com', 'Manager@123', false);
    auth.createSession(result.user, true); // True stores session persistently
    
    // Check permissions
    expect(auth.hasPermission('approve_leave')).toBe(true);
    expect(auth.hasPermission('delete_employees')).toBe(false); // Admin only
  });
  
  test('mapJobRole identifies correct system tiers from strings', () => {
    expect(auth.mapJobRole('HR Admin')).toBe('admin');
    expect(auth.mapJobRole('Team Lead / Manager')).toBe('manager');
    expect(auth.mapJobRole('Senior Employee')).toBe('employee');
    expect(auth.mapJobRole('UnknownTitle')).toBe('employee'); // Default
  });
});
