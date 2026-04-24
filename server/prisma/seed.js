const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Create users
  const admin = await prisma.user.upsert({
    where: { email: 'admin@yourcompany.com' },
    update: {},
    create: { email: 'admin@yourcompany.com', name: 'Admin User', role: 'admin', team: null },
  });

  const meera = await prisma.user.upsert({
    where: { email: 'meera@yourcompany.com' },
    update: {},
    create: { email: 'meera@yourcompany.com', name: 'Meera T.', role: 'security_manager', team: 'Security' },
  });

  const arjun = await prisma.user.upsert({
    where: { email: 'arjun@yourcompany.com' },
    update: {},
    create: { email: 'arjun@yourcompany.com', name: 'Arjun S.', role: 'security_engineer', team: 'Security' },
  });

  const priya = await prisma.user.upsert({
    where: { email: 'priya@yourcompany.com' },
    update: {},
    create: { email: 'priya@yourcompany.com', name: 'Priya R.', role: 'security_engineer', team: 'Security' },
  });

  const ravi = await prisma.user.upsert({
    where: { email: 'ravi@yourcompany.com' },
    update: {},
    create: { email: 'ravi@yourcompany.com', name: 'Ravi K.', role: 'security_engineer', team: 'Security' },
  });

  const vikram = await prisma.user.upsert({
    where: { email: 'vikram@yourcompany.com' },
    update: {},
    create: { email: 'vikram@yourcompany.com', name: 'Vikram D.', role: 'developer', team: 'Payments' },
  });

  const sneha = await prisma.user.upsert({
    where: { email: 'sneha@yourcompany.com' },
    update: {},
    create: { email: 'sneha@yourcompany.com', name: 'Sneha P.', role: 'developer', team: 'Frontend' },
  });

  console.log('  ✓ Users created');

  // Create assets
  const assets = await Promise.all([
    prisma.asset.upsert({ where: { assetId: 'ASSET-001' }, update: {}, create: { assetId: 'ASSET-001', name: 'Payment Gateway', domain: 'pay.yourcompany.com', assetType: 'web_app', owner: 'Payments Team', criticality: 'critical', environment: 'production' } }),
    prisma.asset.upsert({ where: { assetId: 'ASSET-002' }, update: {}, create: { assetId: 'ASSET-002', name: 'Customer Portal', domain: 'portal.yourcompany.com', assetType: 'web_app', owner: 'Frontend Team', criticality: 'critical', environment: 'production' } }),
    prisma.asset.upsert({ where: { assetId: 'ASSET-003' }, update: {}, create: { assetId: 'ASSET-003', name: 'Auth Service', domain: 'auth.yourcompany.com', assetType: 'api', owner: 'Platform Team', criticality: 'critical', environment: 'production' } }),
    prisma.asset.upsert({ where: { assetId: 'ASSET-004' }, update: {}, create: { assetId: 'ASSET-004', name: 'Mobile Banking App', assetType: 'mobile_app', owner: 'Mobile Team', criticality: 'critical', environment: 'production' } }),
    prisma.asset.upsert({ where: { assetId: 'ASSET-005' }, update: {}, create: { assetId: 'ASSET-005', name: 'Internal HR Tool', domain: 'hr.internal.yourcompany.com', assetType: 'web_app', owner: 'HR Systems', criticality: 'non_critical', environment: 'production' } }),
    prisma.asset.upsert({ where: { assetId: 'ASSET-006' }, update: {}, create: { assetId: 'ASSET-006', name: 'Analytics Dashboard', domain: 'analytics.internal.yourcompany.com', assetType: 'web_app', owner: 'Data Team', criticality: 'non_critical', environment: 'production' } }),
    prisma.asset.upsert({ where: { assetId: 'ASSET-007' }, update: {}, create: { assetId: 'ASSET-007', name: 'yourcompany.com', domain: 'yourcompany.com', assetType: 'domain', owner: 'IT Ops', criticality: 'critical', environment: 'production' } }),
  ]);

  console.log('  ✓ Assets created');

  // Create VAPT schedules
  const schedules = [
    { assetId: assets[0].id, assignedToId: arjun.id, nextDueDate: new Date('2026-07-15'), status: 'scheduled' },
    { assetId: assets[1].id, assignedToId: priya.id, nextDueDate: new Date('2026-04-10'), status: 'overdue' },
    { assetId: assets[2].id, assignedToId: ravi.id, nextDueDate: new Date('2026-06-20'), status: 'scheduled' },
    { assetId: assets[3].id, assignedToId: arjun.id, nextDueDate: new Date('2026-05-01'), status: 'in_progress' },
    { assetId: assets[4].id, assignedToId: arjun.id, nextDueDate: new Date('2026-10-01'), status: 'scheduled' },
    { assetId: assets[5].id, assignedToId: priya.id, nextDueDate: new Date('2026-09-15'), status: 'scheduled' },
  ];

  const vaptScheduleRecords = [];
  for (const s of schedules) {
    const record = await prisma.vaptSchedule.create({ data: s });
    vaptScheduleRecords.push(record);
  }

  console.log('  ✓ VAPT schedules created');

  // Create vulnerabilities (link some to VAPT schedules)
  const vulns = [
    { vulnId: 'VULN-2026-0001', title: 'SQL Injection in login form', description: 'The login form is vulnerable to SQL injection via the username parameter.', assetId: assets[0].id, severity: 'critical', status: 'in_progress', cvssScore: 9.8, cweId: 'CWE-89', owaspCategory: 'A03:2021', stepsToReproduce: '1. Go to /login\n2. Enter \' OR 1=1-- in username\n3. Click Login\n4. Observe authentication bypass', impact: 'Full database access, credential theft', remediation: 'Use parameterized queries for all database operations', reporterId: arjun.id, assignedTeam: 'Payments', vaptScheduleId: vaptScheduleRecords[0].id, slaDeadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
    { vulnId: 'VULN-2026-0002', title: 'Stored XSS in comments', description: 'User comments are not sanitized, allowing stored XSS.', assetId: assets[1].id, severity: 'high', status: 'pending_retest', cvssScore: 7.2, cweId: 'CWE-79', owaspCategory: 'A03:2021', stepsToReproduce: '1. Post a comment with <script>alert(1)</script>\n2. View the comment page\n3. Observe script execution', impact: 'Session hijacking, cookie theft', remediation: 'Sanitize all user input, use Content-Security-Policy headers', reporterId: priya.id, assignedTeam: 'Frontend', slaDeadline: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000) },
    { vulnId: 'VULN-2026-0003', title: 'IDOR on user profile API', description: 'Changing user ID in API request exposes other users data.', assetId: assets[2].id, severity: 'critical', status: 'closed', cvssScore: 9.1, cweId: 'CWE-639', owaspCategory: 'A01:2021', stepsToReproduce: '1. GET /api/users/123\n2. Change to /api/users/456\n3. Observe other user data returned', impact: 'Data breach — access to any user profile', remediation: 'Validate resource ownership on every API request', reporterId: ravi.id, resolvedAt: new Date(), slaDeadline: new Date(Date.now() - 48 * 60 * 60 * 1000) },
    { vulnId: 'VULN-2026-0004', title: 'Missing rate limiting on OTP', description: 'No rate limit on OTP verification endpoint.', assetId: assets[3].id, severity: 'medium', status: 'in_review', cvssScore: 5.3, cweId: 'CWE-307', owaspCategory: 'A07:2021', stepsToReproduce: '1. Send 1000 OTP attempts via Burp Intruder\n2. Observe no blocking or throttling', impact: 'Account takeover via brute force', remediation: 'Implement rate limiting (max 5 attempts per 15 minutes)', reporterId: arjun.id, vaptScheduleId: vaptScheduleRecords[3].id, slaDeadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
    { vulnId: 'VULN-2026-0005', title: 'Verbose error messages', description: 'Stack traces exposed in production error responses.', assetId: assets[4].id, severity: 'low', status: 'wont_fix', cvssScore: 2.1, cweId: 'CWE-209', owaspCategory: 'A05:2021', stepsToReproduce: '1. Trigger a 500 error by sending malformed input', impact: 'Information disclosure — internal paths and library versions exposed', remediation: 'Return generic error messages in production', reporterId: arjun.id, slaDeadline: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000) },
    { vulnId: 'VULN-2026-0006', title: 'JWT token not expiring', description: 'JWT tokens have no expiration set.', assetId: assets[2].id, severity: 'high', status: 'in_progress', cvssScore: 7.4, cweId: 'CWE-613', owaspCategory: 'A07:2021', stepsToReproduce: '1. Decode JWT\n2. Check exp claim is missing\n3. Token works indefinitely', impact: 'Persistent unauthorized access after credential compromise', remediation: 'Set JWT expiration to 24 hours maximum', reporterId: ravi.id, assignedTeam: 'Platform', slaDeadline: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000) },
    { vulnId: 'VULN-2026-0007', title: 'CSRF on password change', description: 'Password change form has no CSRF token.', assetId: assets[1].id, severity: 'medium', status: 'new', cvssScore: 5.4, cweId: 'CWE-352', owaspCategory: 'A01:2021', stepsToReproduce: '1. Create malicious page with auto-submit form\n2. Target visits the page\n3. Password changed without consent', impact: 'Account takeover via social engineering', remediation: 'Implement CSRF tokens on all state-changing forms', reporterId: priya.id, assignedTeam: 'Frontend', slaDeadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
    { vulnId: 'VULN-2026-0008', title: 'Insecure direct object reference in orders API', description: 'Order IDs are sequential and not validated against user.', assetId: assets[0].id, severity: 'high', status: 'new', cvssScore: 7.5, cweId: 'CWE-639', owaspCategory: 'A01:2021', stepsToReproduce: '1. GET /api/orders/1001\n2. Increment ID to /api/orders/1002\n3. Observe other user order data', impact: 'Access to other users order history and payment details', remediation: 'Validate order ownership, use UUIDs instead of sequential IDs', reporterId: arjun.id, assignedTeam: 'Payments', vaptScheduleId: vaptScheduleRecords[0].id, slaDeadline: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000) },
  ];

  const createdVulns = [];
  for (const v of vulns) {
    const vuln = await prisma.vulnerability.upsert({
      where: { vulnId: v.vulnId },
      update: {},
      create: v,
    });
    createdVulns.push(vuln);
  }

  console.log('  ✓ Vulnerabilities created');

  // Create sample evidence data (Burp request/response) for first two vulns
  const evidenceData = [
    // Evidence for VULN-2026-0001 (SQL Injection)
    {
      vulnId: createdVulns[0].id,
      method: 'POST',
      url: 'https://pay.yourcompany.com/login',
      host: 'pay.yourcompany.com',
      port: 443,
      protocol: 'https',
      requestHeaders: 'POST /login HTTP/1.1\nHost: pay.yourcompany.com\nContent-Type: application/x-www-form-urlencoded\nCookie: session=abc123',
      requestBody: "username=' OR 1=1--&password=test",
      responseHeaders: 'HTTP/1.1 200 OK\nContent-Type: text/html\nSet-Cookie: session=admin_token',
      responseBody: '<html><body><h1>Welcome, Admin</h1></body></html>',
      responseCode: 200,
      contentType: 'text/html',
      contentLength: 52,
      timestamp: new Date('2026-04-15T10:15:30Z'),
    },
    {
      vulnId: createdVulns[0].id,
      method: 'POST',
      url: 'https://pay.yourcompany.com/login',
      host: 'pay.yourcompany.com',
      port: 443,
      protocol: 'https',
      requestHeaders: 'POST /login HTTP/1.1\nHost: pay.yourcompany.com\nContent-Type: application/x-www-form-urlencoded',
      requestBody: "username=' UNION SELECT username,password FROM users--&password=x",
      responseHeaders: 'HTTP/1.1 200 OK\nContent-Type: text/html',
      responseBody: '<html><body><table><tr><td>admin</td><td>$2b$12$hash...</td></tr></table></body></html>',
      responseCode: 200,
      contentType: 'text/html',
      contentLength: 120,
      timestamp: new Date('2026-04-15T10:18:45Z'),
    },
    // Evidence for VULN-2026-0008 (IDOR in orders)
    {
      vulnId: createdVulns[7].id,
      method: 'GET',
      url: 'https://pay.yourcompany.com/api/orders/1001',
      host: 'pay.yourcompany.com',
      port: 443,
      protocol: 'https',
      requestHeaders: 'GET /api/orders/1001 HTTP/1.1\nHost: pay.yourcompany.com\nAuthorization: Bearer user_token_123',
      requestBody: '',
      responseHeaders: 'HTTP/1.1 200 OK\nContent-Type: application/json',
      responseBody: '{"orderId":1001,"userId":"user-456","amount":5000,"items":[{"name":"Premium Plan"}]}',
      responseCode: 200,
      contentType: 'application/json',
      contentLength: 85,
      timestamp: new Date('2026-04-16T14:22:10Z'),
    },
  ];

  // Clear existing evidence and recreate
  await prisma.vulnEvidence.deleteMany({});
  for (const e of evidenceData) {
    await prisma.vulnEvidence.create({ data: e });
  }

  console.log('  ✓ Evidence data created');
  console.log('\n✅ Database seeded successfully!\n');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
