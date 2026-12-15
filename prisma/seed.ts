import { PrismaClient, ApprovalDecision, RequestStatus, Priority, StepType } from '@prisma/client';
import bcrypt from 'bcryptjs';

const db = new PrismaClient();
const DEMO_PASSWORD = 'Demo@12345';
const YEAR = new Date().getFullYear();

const departments = [
  { code: 'IT', name: 'Teknologi Informasi' },
  { code: 'HR', name: 'Human Resources' },
  { code: 'FIN', name: 'Keuangan' },
  { code: 'OPS', name: 'Operasional' },
  { code: 'LEGAL', name: 'Legal & Compliance' },
  { code: 'PROC', name: 'Procurement & Vendor Management' },
  { code: 'RISK', name: 'Risk Management & Internal Control' },
  { code: 'COMMS', name: 'Corporate Communication' },
];

const roleDefinitions = [
  ['SUPER_ADMIN', 'Super Administrator'],
  ['ADMIN', 'Administrator'],
  ['DEPT_MANAGER', 'Department Manager'],
  ['APPROVER', 'Approver'],
  ['EMPLOYEE', 'Employee / Requester'],
] as const;

const workflowDefinitions = [
  { code: 'GENERAL', name: 'Pengajuan Umum', category: 'Administrasi', description: 'Alur standar untuk kebutuhan operasional lintas unit.', steps: [
    { type: StepType.FIRST_APPROVAL, name: 'Persetujuan Manajer Unit', role: 'DEPT_MANAGER', hours: 48 },
    { type: StepType.FINAL_APPROVAL, name: 'Persetujuan Administrator', role: 'ADMIN', hours: 48 },
  ] },
  { code: 'PURCHASE', name: 'Permintaan Pengadaan', category: 'Pengadaan', description: 'Permintaan pembelian barang dan jasa dengan verifikasi anggaran.', steps: [
    { type: StepType.DOCUMENT_VERIFICATION, name: 'Verifikasi Dokumen', role: 'APPROVER', hours: 24 },
    { type: StepType.FIRST_APPROVAL, name: 'Persetujuan Manajer Unit', role: 'DEPT_MANAGER', hours: 48 },
    { type: StepType.FINAL_APPROVAL, name: 'Persetujuan Keuangan', role: 'ADMIN', hours: 72 },
  ] },
  { code: 'LEAVE', name: 'Cuti dan Izin', category: 'Kepegawaian', description: 'Pengajuan cuti tahunan, izin, dan ketidakhadiran.', steps: [
    { type: StepType.FIRST_APPROVAL, name: 'Persetujuan Atasan', role: 'DEPT_MANAGER', hours: 24 },
    { type: StepType.FINAL_APPROVAL, name: 'Validasi HR', role: 'APPROVER', hours: 48 },
  ] },
  { code: 'IT_ACCESS', name: 'Permintaan Akses Sistem', category: 'Teknologi Informasi', description: 'Permintaan akses aplikasi, server, dan layanan internal.', steps: [
    { type: StepType.DOCUMENT_VERIFICATION, name: 'Pemeriksaan Kebutuhan', role: 'APPROVER', hours: 24 },
    { type: StepType.FIRST_APPROVAL, name: 'Persetujuan Manajer', role: 'DEPT_MANAGER', hours: 24 },
    { type: StepType.FINAL_APPROVAL, name: 'Provisioning & Persetujuan TI', role: 'ADMIN', hours: 48 },
  ] },
  { code: 'CONTRACT', name: 'Review Dokumen Kontrak', category: 'Legal', description: 'Review dan persetujuan dokumen kerja sama atau kontrak.', steps: [
    { type: StepType.DOCUMENT_VERIFICATION, name: 'Pemeriksaan Kelengkapan', role: 'APPROVER', hours: 48 },
    { type: StepType.FIRST_APPROVAL, name: 'Persetujuan Manajer Unit', role: 'DEPT_MANAGER', hours: 48 },
    { type: StepType.FINAL_APPROVAL, name: 'Persetujuan Legal (2 pihak)', role: 'ADMIN', hours: 72, approvals: 2 },
  ] },
  { code: 'TRAVEL', name: 'Perjalanan Dinas', category: 'Perjalanan Dinas', description: 'Permohonan perjalanan dinas, estimasi biaya, dan pertanggungjawaban.', steps: [
    { type: StepType.DOCUMENT_VERIFICATION, name: 'Verifikasi Agenda dan Anggaran', role: 'APPROVER', hours: 24 },
    { type: StepType.FIRST_APPROVAL, name: 'Persetujuan Atasan', role: 'DEPT_MANAGER', hours: 24 },
    { type: StepType.FINAL_APPROVAL, name: 'Validasi Administrasi', role: 'ADMIN', hours: 48 },
  ] },
  { code: 'EXPENSE', name: 'Reimbursement & Biaya Operasional', category: 'Keuangan', description: 'Klaim biaya operasional dengan pemeriksaan bukti transaksi.', steps: [
    { type: StepType.DOCUMENT_VERIFICATION, name: 'Verifikasi Bukti Transaksi', role: 'APPROVER', hours: 24 },
    { type: StepType.FIRST_APPROVAL, name: 'Persetujuan Manajer', role: 'DEPT_MANAGER', hours: 48 },
    { type: StepType.FINAL_APPROVAL, name: 'Validasi Keuangan', role: 'ADMIN', hours: 48 },
  ] },
  { code: 'INCIDENT', name: 'Pelaporan Insiden & Risiko', category: 'Manajemen Risiko', description: 'Pencatatan insiden operasional, analisis dampak, dan tindak lanjut mitigasi.', steps: [
    { type: StepType.DOCUMENT_VERIFICATION, name: 'Triage dan Klasifikasi Risiko', role: 'APPROVER', hours: 8 },
    { type: StepType.FIRST_APPROVAL, name: 'Validasi Pemilik Risiko', role: 'DEPT_MANAGER', hours: 24 },
    { type: StepType.FINAL_APPROVAL, name: 'Persetujuan Pengendalian', role: 'ADMIN', hours: 48 },
  ] },
  { code: 'COMMS', name: 'Publikasi & Komunikasi Korporat', category: 'Komunikasi', description: 'Review materi publikasi, komunikasi eksternal, dan persetujuan konten.', steps: [
    { type: StepType.DOCUMENT_VERIFICATION, name: 'Review Materi dan Identitas', role: 'APPROVER', hours: 24 },
    { type: StepType.FIRST_APPROVAL, name: 'Persetujuan Kepala Unit', role: 'DEPT_MANAGER', hours: 24 },
    { type: StepType.FINAL_APPROVAL, name: 'Persetujuan Publikasi', role: 'ADMIN', hours: 48 },
  ] },
];

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const roleIds: Record<string, string> = {};
  for (const [code, name] of roleDefinitions) {
    const role = await db.role.upsert({ where: { code }, update: { name }, create: { code, name, isSystem: true } });
    roleIds[code] = role.id;
  }

  // Demo permission catalogue and role matrix for RBAC demonstrations.
  const permissionDefinitions = [
    ['dashboard:read', 'Melihat dashboard'],
    ['request:create', 'Membuat pengajuan'],
    ['request:read:own', 'Melihat pengajuan sendiri'],
    ['request:read:department', 'Melihat pengajuan unit kerja'],
    ['request:read:all', 'Melihat seluruh pengajuan'],
    ['request:update:own', 'Mengubah draft pengajuan sendiri'],
    ['request:cancel:own', 'Membatalkan pengajuan sendiri'],
    ['request:comment', 'Menambahkan komentar pengajuan'],
    ['approval:read:assigned', 'Melihat tugas persetujuan'],
    ['approval:decide', 'Memberikan keputusan persetujuan'],
    ['document:verify', 'Memverifikasi dokumen'],
    ['document:upload', 'Mengunggah dokumen pendukung'],
    ['workflow:read', 'Melihat katalog workflow'],
    ['workflow:manage', 'Mengelola workflow'],
    ['user:read', 'Melihat direktori pengguna'],
    ['user:manage', 'Mengelola akun pengguna'],
    ['role:manage', 'Mengelola role dan permission'],
    ['department:manage', 'Mengelola unit kerja'],
    ['report:read', 'Melihat laporan'],
    ['report:export', 'Mengekspor laporan'],
    ['audit:read', 'Melihat audit trail'],
    ['setting:manage', 'Mengelola pengaturan sistem'],
    ['notification:read', 'Melihat notifikasi'],
  ] as const;
  const permissionIds: Record<string, string> = {};
  for (const [code, name] of permissionDefinitions) {
    const permission = await db.permission.upsert({ where: { code }, update: { name }, create: { code, name } });
    permissionIds[code] = permission.id;
  }
  const rolePermissionCodes: Record<string, string[]> = {
    SUPER_ADMIN: permissionDefinitions.map(([code]) => code),
    ADMIN: ['dashboard:read', 'request:read:all', 'approval:read:assigned', 'approval:decide', 'request:comment', 'document:upload', 'workflow:read', 'workflow:manage', 'user:read',
      'user:manage', 'role:manage', 'department:manage', 'report:read', 'report:export', 'audit:read',
      'setting:manage', 'notification:read'],
    DEPT_MANAGER: ['dashboard:read', 'request:read:department', 'approval:read:assigned', 'approval:decide',
      'document:verify', 'document:upload', 'workflow:read', 'report:read', 'notification:read', 'request:comment'],
    APPROVER: ['dashboard:read', 'request:read:department', 'approval:read:assigned', 'approval:decide',
      'document:verify', 'document:upload', 'workflow:read', 'notification:read', 'request:comment'],
    EMPLOYEE: ['dashboard:read', 'request:create', 'request:read:own', 'request:update:own',
      'request:cancel:own', 'request:comment', 'document:upload', 'notification:read'],
  };
  for (const [roleCode, codes] of Object.entries(rolePermissionCodes)) {
    for (const code of codes) {
      await db.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: roleIds[roleCode], permissionId: permissionIds[code] } },
        update: {},
        create: { roleId: roleIds[roleCode], permissionId: permissionIds[code] },
      });
    }
  }

  const departmentIds: Record<string, string> = {};
  for (const item of departments) {
    const department = await db.department.upsert({ where: { code: item.code }, update: { name: item.name, isActive: true }, create: item });
    departmentIds[item.code] = department.id;
  }

  // 1 super admin, 2 admins, 8 managers, 24 approvers, 96 employees = 131 demo users.
  const userSpecs: Array<{ username: string; name: string; role: string; department: string }> = [
    { username: 'superadmin', name: 'Alexandra Putri', role: 'SUPER_ADMIN', department: 'IT' },
    { username: 'admin.ops', name: 'Rizky Pratama', role: 'ADMIN', department: 'IT' },
    { username: 'admin.hr', name: 'Nadia Permata', role: 'ADMIN', department: 'HR' },
  ];
  const managerNames = ['Budi Santoso', 'Maya Lestari', 'Dimas Saputra', 'Sinta Maharani', 'Fajar Nugroho', 'Intan Permadi', 'Rangga Mahesa', 'Putri Amelia'];
  departments.forEach((d, i) => userSpecs.push({ username: `manager.${d.code.toLowerCase()}`, name: managerNames[i], role: 'DEPT_MANAGER', department: d.code }));
  departments.forEach((d, i) => {
    for (let n = 1; n <= 3; n++) userSpecs.push({ username: `approver.${d.code.toLowerCase()}${n}`, name: `${['Ayu', 'Bagas', 'Citra', 'Dewi', 'Eko', 'Gita', 'Hendra', 'Indah'][(i + n - 1) % 8]} ${['Wibowo', 'Kusuma', 'Saputra'][n - 1]}`, role: 'APPROVER', department: d.code });
  });
  departments.forEach((d, i) => {
    for (let n = 1; n <= 12; n++) {
      const firstNames = ['Andi', 'Rina', 'Yoga', 'Laras', 'Tio', 'Nadia', 'Fikri', 'Dinda', 'Rafi', 'Salsa', 'Bayu', 'Nisa'];
      const lastNames = ['Wijaya', 'Puspita', 'Prakoso', 'Anindya', 'Firmansyah', 'Permata', 'Ramadhan', 'Utami'];
      userSpecs.push({
        username: `staff.${d.code.toLowerCase()}${String(n).padStart(2, '0')}`,
        name: `${firstNames[(n - 1) % firstNames.length]} ${lastNames[(i + n - 1) % lastNames.length]}`,
        role: 'EMPLOYEE',
        department: d.code,
      });
    }
  });

  const usersByEmail: Record<string, { id: string; department: string; role: string }> = {};
  for (const spec of userSpecs) {
    const email = `${spec.username}@flowcore.local`;
    const manager = spec.role === 'EMPLOYEE' || spec.role === 'APPROVER'
      ? await db.user.findUnique({ where: { email: `manager.${spec.department.toLowerCase()}@flowcore.local` } })
      : null;
    const user = await db.user.upsert({ where: { email }, update: { name: spec.name, isActive: true, passwordHash, managerId: manager?.id ?? null }, create: {
      email, name: spec.name, passwordHash, managerId: manager?.id,
    } });
    await db.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: roleIds[spec.role] } }, update: {}, create: { userId: user.id, roleId: roleIds[spec.role] } });
    await db.departmentMember.upsert({ where: { departmentId_userId: { departmentId: departmentIds[spec.department], userId: user.id } }, update: {}, create: { departmentId: departmentIds[spec.department], userId: user.id } });
    usersByEmail[email] = { id: user.id, department: spec.department, role: spec.role };
  }
  for (const d of departments) {
    const manager = usersByEmail[`manager.${d.code.toLowerCase()}@flowcore.local`];
    await db.department.update({ where: { id: departmentIds[d.code] }, data: { managerId: manager.id } });
  }

  // Seed baseline organization settings for system configuration screens.
  const systemSettings = [
    ['organization.name', 'FlowCore Demo Organization'],
    ['organization.timezone', 'Asia/Jakarta'],
    ['organization.locale', 'id-ID'],
    ['workflow.default_sla_hours', 48],
    ['workflow.escalation_enabled', true],
    ['security.session_timeout_minutes', 30],
    ['security.max_failed_logins', 5],
    ['notifications.email_enabled', false],
    ['reports.default_period_days', 30],
    ['demo.dataset_version', '2.2'],
  ] as const;
  for (const [key, value] of systemSettings) {
    await db.systemSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
  }

  const superAdmin = usersByEmail['superadmin@flowcore.local'];
  const workflowVersions: Array<{ id: string; code: string; department: string }> = [];
  for (const def of workflowDefinitions) {
    const deptCode = def.code === 'GENERAL' ? null
      : def.code === 'CONTRACT' ? 'LEGAL'
      : def.code === 'LEAVE' ? 'HR'
      : def.code === 'PURCHASE' || def.code === 'EXPENSE' ? 'FIN'
      : def.code === 'TRAVEL' ? 'OPS'
      : def.code === 'INCIDENT' ? 'RISK'
      : def.code === 'COMMS' ? 'COMMS'
      : def.code === 'IT_ACCESS' ? 'IT' : 'PROC';
    const workflow = await db.workflow.upsert({ where: { code: def.code }, update: {
      name: def.name, description: def.description, category: def.category, isActive: true, departmentId: deptCode ? departmentIds[deptCode] : null,
    }, create: { code: def.code, name: def.name, description: def.description, category: def.category,
      departmentId: deptCode ? departmentIds[deptCode] : null, createdById: superAdmin.id } });
    let version = await db.workflowVersion.findFirst({ where: { workflowId: workflow.id, version: 1 } });
    if (!version) {
      version = await db.workflowVersion.create({ data: { workflowId: workflow.id, version: 1, isPublished: true,
        formSchema: { fields: [
          { name: 'purpose', label: 'Tujuan Pengajuan', type: 'textarea', required: true },
          { name: 'neededDate', label: 'Tanggal Dibutuhkan', type: 'date', required: false },
          { name: 'estimatedCost', label: 'Estimasi Biaya', type: 'number', required: false },
        ] },
        steps: { create: def.steps.map((s, index) => ({ order: index + 1, type: s.type, name: s.name,
          approverRoleCode: s.role, deadlineHours: s.hours, isRequired: true, minApprovals: ('approvals' in s ? s.approvals : 1) })) } } });
    }
    for (const [index, stepDef] of def.steps.entries()) {
      await db.workflowStep.updateMany({
        where: { versionId: version.id, order: index + 1 },
        data: { name: stepDef.name, type: stepDef.type, approverRoleCode: stepDef.role,
          deadlineHours: stepDef.hours, minApprovals: ('approvals' in stepDef ? stepDef.approvals : 1) },
      });
    }
    workflowVersions.push({ id: version.id, code: def.code, department: deptCode ?? 'ALL' });
  }

  // Re-running the seed replaces only generated demo requests; other records remain intact.
  await db.request.deleteMany({ where: { number: { startsWith: 'FC-DEMO-' } } });
  const statuses: RequestStatus[] = [
    RequestStatus.PENDING_APPROVAL, RequestStatus.PENDING_APPROVAL, RequestStatus.COMPLETED,
    RequestStatus.COMPLETED, RequestStatus.REJECTED, RequestStatus.REVISION_REQUIRED,
    RequestStatus.DRAFT, RequestStatus.CANCELLED, RequestStatus.COMPLETED, RequestStatus.PENDING_APPROVAL,
    RequestStatus.PENDING_APPROVAL, RequestStatus.COMPLETED, RequestStatus.REVISION_REQUIRED, RequestStatus.REJECTED,
  ];
  const titles = [
    'Permintaan laptop untuk staf baru', 'Pengadaan lisensi perangkat lunak', 'Cuti tahunan bulan depan',
    'Permintaan akses aplikasi keuangan', 'Review kontrak penyedia layanan', 'Perbaikan jaringan ruang kerja',
    'Permintaan perjalanan dinas', 'Penggantian perangkat kerja', 'Pembaruan data vendor', 'Permohonan akses repository',
    'Pengadaan perangkat rapat hybrid', 'Permintaan pelatihan keamanan informasi', 'Penyesuaian jadwal kerja',
    'Review dokumen kerja sama', 'Penambahan kapasitas server', 'Permintaan akun sistem internal',
    'Pengajuan reimbursement operasional', 'Pemeliharaan perangkat kantor', 'Permintaan cuti keluarga',
    'Persetujuan dokumen kebijakan', 'Pengadaan perangkat keamanan jaringan', 'Permohonan akses data analitik',
    'Penggantian biaya transportasi', 'Penyelenggaraan kegiatan internal', 'Penilaian risiko vendor',
    'Permohonan publikasi siaran pers', 'Perpanjangan lisensi aplikasi', 'Permintaan ruang rapat eksternal',
    'Pembaruan SOP unit kerja', 'Pelaporan insiden keamanan informasi', 'Permintaan jasa konsultansi',
    'Pengadaan perlengkapan kantor', 'Permohonan kerja fleksibel', 'Pendaftaran pelatihan profesional',
    'Review nota kesepahaman', 'Permintaan pemeliharaan fasilitas', 'Pengajuan biaya representasi',
  ];
  const priorities = [Priority.NORMAL, Priority.HIGH, Priority.LOW, Priority.URGENT, Priority.NORMAL];
  const allEmployeeSpecs = userSpecs.filter((u) => u.role === 'EMPLOYEE');
  let created = 0;
  for (let i = 0; i < 500; i++) {
    const employeeSpec = allEmployeeSpecs[i % allEmployeeSpecs.length];
    const employeeEmail = `${employeeSpec.username}@flowcore.local`;
    const employee = usersByEmail[employeeEmail];
    const availableWorkflows = workflowVersions.filter((item) => item.department === employeeSpec.department || item.department === 'ALL');
    const wf = availableWorkflows[i % availableWorkflows.length];
    const version = await db.workflowVersion.findUniqueOrThrow({ where: { id: wf.id }, include: { steps: { orderBy: { order: 'asc' } } } });
    const status = statuses[i % statuses.length];
    const createdAt = new Date(Date.now() - (i * 1.7 + 1) * 86_400_000);
    const submittedAt = status === RequestStatus.DRAFT ? null : new Date(createdAt.getTime() + 2 * 3_600_000);
    const terminal = [RequestStatus.COMPLETED, RequestStatus.REJECTED, RequestStatus.CANCELLED].includes(status);
    const completedAt = status === RequestStatus.COMPLETED ? new Date(createdAt.getTime() + (1 + (i % 5)) * 86_400_000) : null;
    const currentOrder = status === RequestStatus.PENDING_APPROVAL ? (i % 3 === 0 && version.steps.length > 1 ? 2 : 1) : null;
    const request = await db.request.create({ data: {
      number: `FC-DEMO-${YEAR}-${String(i + 1).padStart(5, '0')}`,
      title: titles[i % titles.length], category: workflowDefinitions.find((x) => x.code === wf.code)!.category,
      description: `Pengajuan demo ${i + 1}. Data ini disediakan untuk menguji alur kerja, pemantauan status, dan laporan FlowCore.`,
      priority: priorities[i % priorities.length], status, requesterId: employee.id,
      departmentId: departmentIds[employee.department], versionId: version.id, currentStepOrder: currentOrder,
      submittedAt, completedAt, createdAt,
      fields: { create: [
        { key: 'purpose', value: `Kebutuhan operasional untuk ${titles[i % titles.length].toLowerCase()}.` },
        { key: 'neededDate', value: new Date(createdAt.getTime() + 14 * 86_400_000).toISOString().slice(0, 10) },
        { key: 'estimatedCost', value: (i + 1) * 275000 },
        { key: 'costCenter', value: `${employee.department}-CC-${String((i % 8) + 1).padStart(3, '0')}` },
        { key: 'location', value: ['Jakarta', 'Bandung', 'Surabaya', 'Yogyakarta', 'Semarang', 'Medan', 'Makassar'][i % 7] },
        { key: 'vendorName', value: ['PT Solusi Digital Nusantara', 'CV Mitra Karya', 'PT Sarana Prima', 'PT Data Integrasi', 'Internal / Tidak Ada'][i % 5] },
        { key: 'riskLevel', value: ['LOW', 'MEDIUM', 'HIGH'][i % 3] },
        { key: 'businessImpact', value: ['Rendah', 'Sedang', 'Tinggi'][i % 3] },
        { key: 'fundingSource', value: ['Anggaran Operasional', 'Anggaran Unit', 'Investasi Teknologi'][i % 3] },
        { key: 'referenceNumber', value: `REF/${employee.department}/${YEAR}/${String(i + 1).padStart(5, '0')}` },
      ] },
    } });

    if (status !== RequestStatus.DRAFT) {
      const manager = usersByEmail[`manager.${employee.department.toLowerCase()}@flowcore.local`];
      const approver = usersByEmail[`approver.${employee.department.toLowerCase()}${1 + (i % 3)}@flowcore.local`];
      const admin = usersByEmail['admin.ops@flowcore.local'];
      const adminHr = usersByEmail['admin.hr@flowcore.local'];
      const approvalRows = version.steps.filter((step) => status !== RequestStatus.PENDING_APPROVAL || step.order <= (currentOrder ?? 1))
        .flatMap((step, stepIndex) => {
          let decision: ApprovalDecision = ApprovalDecision.PENDING;
          let approverId: string | null = null;
          let note: string | undefined;
          let decidedAt: Date | undefined;
          if (status === RequestStatus.COMPLETED || (status === RequestStatus.REJECTED && stepIndex < version.steps.length - 1) || (status === RequestStatus.REVISION_REQUIRED && stepIndex < version.steps.length - 1)) {
            decision = ApprovalDecision.APPROVED; approverId = step.approverRoleCode === 'DEPT_MANAGER' ? manager.id : step.approverRoleCode === 'ADMIN' ? admin.id : approver.id;
            note = 'Dokumen dan kebutuhan telah diperiksa.'; decidedAt = new Date(createdAt.getTime() + (stepIndex + 1) * 12 * 3_600_000);
          } else if (status === RequestStatus.REJECTED && stepIndex === version.steps.length - 1) {
            decision = ApprovalDecision.REJECTED; approverId = admin.id; note = 'Dokumen belum memenuhi ketentuan pengajuan.'; decidedAt = new Date(createdAt.getTime() + 36 * 3_600_000);
          } else if (status === RequestStatus.REVISION_REQUIRED && stepIndex === version.steps.length - 1) {
            decision = ApprovalDecision.REVISION_REQUESTED; approverId = approver.id; note = 'Mohon lengkapi rincian dan lampiran pendukung.'; decidedAt = new Date(createdAt.getTime() + 30 * 3_600_000);
          } else if (status === RequestStatus.CANCELLED) {
            decision = ApprovalDecision.SKIPPED;
          } else if (status === RequestStatus.PENDING_APPROVAL && step.order < (currentOrder ?? 1)) {
            decision = ApprovalDecision.APPROVED; approverId = step.approverRoleCode === 'DEPT_MANAGER' ? manager.id : step.approverRoleCode === 'ADMIN' ? admin.id : approver.id;
            note = 'Disetujui, dilanjutkan ke tahap berikutnya.'; decidedAt = new Date(createdAt.getTime() + 18 * 3_600_000);
          }
          const assignedIds = step.minApprovals > 1 && step.approverRoleCode === 'ADMIN' &&
            [ApprovalDecision.APPROVED, ApprovalDecision.PENDING].includes(decision)
            ? [admin.id, adminHr.id] : (approverId ? [approverId] : [null]);
          return assignedIds.map((assignedId) => ({
            requestId: request.id, stepId: step.id, decision, approverId: assignedId, note, decidedAt,
            dueAt: new Date((submittedAt ?? createdAt).getTime() + (step.deadlineHours ?? 48) * 3_600_000),
          }));
        });
      await db.requestApproval.createMany({ data: approvalRows });
    }

    const requesterComments = [
      'Mohon diproses sesuai kebutuhan unit. Terima kasih.',
      'Dokumen pendukung sudah kami siapkan dan dapat ditinjau.',
      'Kebutuhan ini berkaitan dengan target operasional bulan berjalan.',
      'Mohon konfirmasi apabila terdapat informasi yang perlu dilengkapi.',
      'Jadwal kebutuhan dapat disesuaikan dengan hasil persetujuan.',
    ];
    if (i % 3 === 0) await db.requestComment.create({ data: { requestId: request.id, authorId: employee.id,
      body: requesterComments[i % requesterComments.length], createdAt: new Date(createdAt.getTime() + 4 * 3_600_000) } });
    if (i % 5 === 0 && status !== RequestStatus.DRAFT) {
      const reviewer = usersByEmail[`manager.${employee.department.toLowerCase()}@flowcore.local`];
      await db.requestComment.create({ data: { requestId: request.id, authorId: reviewer.id,
        body: ['Pemeriksaan awal selesai. Mohon pastikan dokumen pendukung sesuai ketentuan.',
          'Mohon tambahkan rincian manfaat dan urgensi kebutuhan.',
          'Data telah diterima dan sedang dikoordinasikan dengan unit terkait.',
          'Mohon klarifikasi estimasi biaya sebelum tahap berikutnya.'][i % 4],
        createdAt: new Date(createdAt.getTime() + 9 * 3_600_000) } });
    }
    if (i % 17 === 0 && status === RequestStatus.REVISION_REQUIRED) {
      const reviewer = usersByEmail[`approver.${employee.department.toLowerCase()}2@flowcore.local`];
      await db.requestComment.create({ data: { requestId: request.id, authorId: reviewer.id,
        body: 'Catatan revisi: lampirkan justifikasi kebutuhan dan rincian biaya yang lebih terperinci.',
        createdAt: new Date(createdAt.getTime() + 15 * 3_600_000) } });
    }
    created++;
  }

  // Demo inbox and audit history to make the supporting modules easy to explore.
  await db.notification.deleteMany({ where: { type: { in: [
    'DEMO_SYSTEM_ANNOUNCEMENT', 'DEMO_SEED_COMPLETE', 'DEMO_APPROVAL_INBOX_READY',
    'DEMO_REQUEST_ACTIVITY', 'DEMO_SLA_REMINDER', 'DEMO_WORKFLOW_UPDATE',
  ] } } });
  await db.activityLog.deleteMany({ where: { action: { in: [
    'DEMO_REQUEST_VIEWED', 'DEMO_REQUEST_SUBMITTED', 'DEMO_APPROVAL_REVIEWED', 'DEMO_COMMENT_ADDED',
    'DEMO_REPORT_EXPORTED', 'DEMO_NOTIFICATION_READ', 'DEMO_WORKFLOW_VIEWED',
    'DEMO_DOCUMENT_VERIFIED', 'DEMO_REQUEST_UPDATED', 'DEMO_REQUEST_DRAFTED', 'DEMO_DATA_SEEDED',
  ] } } });
  const notificationTemplates = [
    { type: 'DEMO_REQUEST_ACTIVITY', title: 'Pengajuan berhasil dicatat', body: 'Nomor pengajuan demo telah tersedia pada daftar pengajuan.', link: '/requests' },
    { type: 'DEMO_APPROVAL_INBOX_READY', title: 'Tugas pemeriksaan menunggu tindakan', body: 'Terdapat pengajuan yang perlu diperiksa sesuai kewenangan Anda.', link: '/approvals' },
    { type: 'DEMO_SLA_REMINDER', title: 'Pengingat batas waktu proses', body: 'Periksa daftar tugas dan pastikan tindak lanjut dilakukan sesuai SLA.', link: '/approvals' },
    { type: 'DEMO_WORKFLOW_UPDATE', title: 'Tahap workflow diperbarui', body: 'Status proses pengajuan demo mengalami pembaruan.', link: '/requests' },
    { type: 'DEMO_SYSTEM_ANNOUNCEMENT', title: 'Informasi pemeliharaan sistem', body: 'Data ini merupakan simulasi pengumuman untuk pengujian pusat notifikasi.', link: '/dashboard' },
  ];
  await db.notification.createMany({ data: userSpecs.flatMap((spec, userIndex) => {
    const user = usersByEmail[`${spec.username}@flowcore.local`];
    return notificationTemplates.map((template, notificationIndex) => ({
      userId: user.id, ...template,
      readAt: (userIndex + notificationIndex) % 4 === 0 ? new Date(Date.now() - (userIndex + notificationIndex + 1) * 20 * 60_000) : null,
      createdAt: new Date(Date.now() - (userIndex * 5 + notificationIndex + 1) * 60 * 60_000),
    }));
  }) });
  await db.notification.create({ data: { userId: superAdmin.id, type: 'DEMO_SEED_COMPLETE', title: 'Data demo berhasil disiapkan',
    body: `${created} pengajuan demo, aktivitas audit, dan akun multi-role tersedia.`, link: '/dashboard' } });
  const activityActors = userSpecs.filter((u) => ['EMPLOYEE', 'APPROVER', 'DEPT_MANAGER'].includes(u.role));
  await db.activityLog.createMany({ data: Array.from({ length: 750 }, (_, index) => {
    const actorSpec = activityActors[index % activityActors.length];
    const actor = usersByEmail[`${actorSpec.username}@flowcore.local`];
    const actions = ['DEMO_REQUEST_VIEWED', 'DEMO_REQUEST_SUBMITTED', 'DEMO_APPROVAL_REVIEWED', 'DEMO_COMMENT_ADDED',
      'DEMO_REPORT_EXPORTED', 'DEMO_NOTIFICATION_READ', 'DEMO_WORKFLOW_VIEWED', 'DEMO_DOCUMENT_VERIFIED', 'DEMO_REQUEST_UPDATED'];
    return { userId: actor.id, action: actions[index % actions.length], entityType: index % 3 === 0 ? 'Request' : index % 3 === 1 ? 'Workflow' : 'Notification',
      entityId: null, ipAddress: `10.${(index % 20) + 1}.${(index % 200) + 1}.${(index % 250) + 1}`,
      metadata: { demo: true, sequence: index + 1, source: 'FlowCore demo seed' },
      createdAt: new Date(Date.now() - (index + 1) * 18 * 60_000) };
  }) });
  await db.activityLog.create({ data: { userId: superAdmin.id, action: 'DEMO_DATA_SEEDED', entityType: 'System',
    metadata: { users: userSpecs.length, departments: departments.length, workflows: workflowDefinitions.length, requests: created, activityLogs: 750 } } });

  console.log(`Seed FlowCore selesai: ${userSpecs.length} pengguna, ${departments.length} departemen, ${workflowDefinitions.length} workflow, ${created} pengajuan demo, 751 aktivitas audit.`);
  console.log(`Password seluruh akun demo: ${DEMO_PASSWORD}`);
  console.log('Seed menghapus dan membuat ulang pengajuan FC-DEMO-*, notifikasi demo, dan aktivitas demo; jangan jalankan pada database production.');
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => { await db.$disconnect(); });
