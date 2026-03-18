const fs = require('fs');
const path = require('path');

// Read the leaves.js source
const leavesCode = fs.readFileSync(path.resolve(__dirname, '../js/leaves.js'), 'utf8');

// Wrap and extract internal functions for testing
const wrapper = `
  ${leavesCode}
  return { calculateDays, isWeekendOrHoliday, COMPANY_HOLIDAYS, handleLeaveTypeChange, setCalcDays };
`;

let leavesModule;

describe('Leave Calculation Unit Tests', () => {

  beforeEach(() => {
    // Scaffold UI expected by leaves.js
    document.body.innerHTML = `
      <div id="leaveAlert"></div>
      <div id="policyBanner" style="display:none;"></div>
      <div id="policyText"></div>
      <div id="currentBalanceDisplay"></div>
      
      <select id="leaveType"></select>
      <select id="leaveDuration">
        <option value="Full">Full Day</option>
        <option value="Half">Half Day</option>
      </select>
      
      <div>
        <input id="startDate" value="" />
        <input id="endDate" value="" />
      </div>
      
      <span id="calcDays"></span>
    `;
    
    // Mock user for local storage
    window.localStorage.clear();
    window.localStorage.setItem('emptrack_user', JSON.stringify({ id: 'U999' }));

    // Evaluate
    leavesModule = new Function(wrapper)();
    
    // Define mock currentUser required by leaves.js
    window.currentUser = { id: 'U999' };
  });

  // 1. Validating Holidays and Weekends
  test('isWeekendOrHoliday correctly identifies weekends', () => {
    // March 1, 2026 is a Sunday
    const sunday = new Date('2026-03-01T12:00:00Z');
    expect(leavesModule.isWeekendOrHoliday(sunday)).toBe(true);
    
    // Feb 28, 2026 is a Saturday
    const saturday = new Date('2026-02-28T12:00:00Z');
    expect(leavesModule.isWeekendOrHoliday(saturday)).toBe(true);

    // March 2, 2026 is a Monday
    const monday = new Date('2026-03-02T12:00:00Z');
    expect(leavesModule.isWeekendOrHoliday(monday)).toBe(false);
  });

  test('isWeekendOrHoliday correctly identifies configured Company Holidays', () => {
    // Jan 26, 2026 is Republic Day
    const holiday = new Date('2026-01-26T12:00:00Z');
    expect(leavesModule.isWeekendOrHoliday(holiday)).toBe(true);
  });

  // 2. DOM-Bound Calculations
  test('calculateDays computes 0 for invalid date ranges', () => {
    document.getElementById('startDate').value = '2026-05-10';
    document.getElementById('endDate').value = '2026-05-01'; // Before start
    
    const days = leavesModule.calculateDays();
    expect(days).toBe(0);
    expect(document.getElementById('calcDays').textContent).toMatch(/Invalid dates/);
  });

  test('calculateDays correctly computes standard work week interval', () => {
    // Mon March 2nd to Wed March 4th (3 Days)
    document.getElementById('startDate').value = '2026-03-02';
    document.getElementById('endDate').value = '2026-03-04';
    
    const days = leavesModule.calculateDays();
    expect(days).toBe(3);
    expect(document.getElementById('calcDays').textContent).toBe('3 Days');
  });

  test('calculateDays excludes weekends naturally during long leaves', () => {
    // Thursday Feb 26th to Tuesday March 3rd 
    // Comprises: Thu, Fri, Sat(X), Sun(X), Mon, Tue = 4 Days
    document.getElementById('startDate').value = '2026-02-26';
    document.getElementById('endDate').value = '2026-03-03';
    
    const days = leavesModule.calculateDays();
    expect(days).toBe(4);
  });

  test('calculateDays sets 0.5 for Half Day duration selects', () => {
    document.getElementById('startDate').value = '2026-03-02';
    document.getElementById('endDate').value = '2026-03-02';
    document.getElementById('leaveDuration').value = 'Half';
    
    const days = leavesModule.calculateDays();
    expect(days).toBe(0.5);
  });
});
