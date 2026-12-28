export type Page<T> = {
  content: T[];
  page: number;
  limit: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
};

export type AttendanceSession = {
  sessionId: string;
  checkInAt: string;
  checkOutAt: string | null;
  status: string;
  checkInDistanceMeters: number;
  checkOutDistanceMeters: number;
  checkInGpsAccuracyMeters?: number;
  checkOutGpsAccuracyMeters?: number;
  closureType?: string | null;
  closureReason?: string | null;
  autoClosedAt?: string | null;
  originalCheckInAt?: string | null;
  attendanceDate?: string | null;
};

export type Attendance = {
  id: string;
  workDate: string;
  attendanceStatus: string;
  totalWorkedMinutes: number;
  totalBreakMinutes: number;
  lateByMinutes: number;
  earlyDepartureByMinutes?: number;
  overtimeMinutes: number;
  activeSession: boolean;
  sessions: AttendanceSession[];
  officeSnapshot?: {
    name: string;
    geofenceRadiusMeters: number;
    locationCode?: string;
    city?: string;
  } | null;
  shiftSnapshot?: {
    shiftName: string;
    startTime: string;
    endTime: string;
    shiftCode?: string;
    expectedBreakMinutes?: number;
    workingDays?: string[];
    scheduledStartAt?: string;
    scheduledEndAt?: string;
  } | null;
};

export type AttendanceStatus = {
  activeSession: boolean;
  attendance: Attendance | null;
  lastCheckInAt: string | null;
  companyDate?: string;
  companyTimeZone?: string;
};

export type Correction = {
  id: string;
  attendanceDate: string;
  missingPunch: string;
  status: string;
  reason: string;
  requestedCheckInAt?: string | null;
  requestedCheckOutAt?: string | null;
  adminResponse?: string | null;
};

export type Leave = {
  id: string;
  leaveTypeName: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: string;
  paid: boolean;
  adminRemarks?: string | null;
  createdAt: string;
  reviewedAt?: string | null;
};

export type Balance = {
  id: string;
  leaveType: string;
  leaveTypeName: string;
  year: number;
  allocatedDays: number;
  usedDays: number;
  pendingDays: number;
  availableDays: number;
};

export type PeriodBalance = {
  id: string;
  leaveType: string;
  period: string;
  allocatedDays: number;
  carriedForwardDays: number;
  usedDays: number;
  pendingDays: number;
  availableDays: number;
};

export type Holiday = {
  id: string;
  name: string;
  date: string;
  description: string | null;
};

export type PayrollAdjustment = {
  type: string;
  description: string;
  amount: number;
};

export type Payroll = {
  id: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  payrollMonth: number;
  payrollYear: number;
  monthlyFixedSalary: number;
  scheduledWorkingDays: number;
  attendedDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  salaryDeduction: number;
  earnings: PayrollAdjustment[];
  deductions: PayrollAdjustment[];
  totalEarnings: number;
  totalDeductions: number;
  netSalary: number;
  status: string;
  finalizedAt: string | null;
  paidAt: string | null;
};

export type PayrollPage = {
  items: Payroll[];
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
};

export type Notification = {
  id: string;
  title: string;
  message: string;
  type: string;
  referenceId: string | null;
  isRead: boolean;
  createdAt: string;
};

export type Profile = {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  designation?: string | null;
  employmentType: string;
  employmentStatus: string;
  joiningDate: string;
  terminationDate?: string | null;
  workLocation?: string | null;
  address?: {
    addressLine1: string;
    addressLine2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  } | null;
  emergencyContact?: {
    name: string;
    relationship: string;
    phone: string;
  } | null;
};
