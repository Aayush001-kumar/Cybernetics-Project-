/**
 * Seed >= 1,000 realistic records into CareLink DynamoDB single-table.
 * Usage:
 *   node scripts/seed.js --dry-run
 *   TABLE_NAME=CareLinkTable-prod AWS_REGION=ap-south-1 node scripts/seed.js
 */
function loadDdbClients() {
  try {
    return {
      ...require('@aws-sdk/client-dynamodb'),
      ...require('@aws-sdk/lib-dynamodb'),
    };
  } catch {
    return {
      ...require('../backend/node_modules/@aws-sdk/client-dynamodb'),
      ...require('../backend/node_modules/@aws-sdk/lib-dynamodb'),
    };
  }
}

const SPECIALTIES = [
  'Cardiology',
  'Dermatology',
  'Pediatrics',
  'Orthopedics',
  'Neurology',
  'General Medicine',
  'Gynecology',
  'Ophthalmology',
];

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const DEFAULT_SLOTS = ['09:00', '09:30', '10:00', '10:30', '14:00', '14:30', '15:00'];
const STATUSES = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED'];

function pad(n, width = 4) {
  return String(n).padStart(width, '0');
}

function buildSeedItems() {
  const items = [];
  const baseDate = new Date('2026-12-01T00:00:00.000Z');

  // 1. 50 Doctors + 300 Weekly Availability entries (350 items)
  for (let i = 1; i <= 50; i += 1) {
    const doctorId = `seed-doc-${pad(i)}`;
    const specialty = SPECIALTIES[(i - 1) % SPECIALTIES.length];
    const name = `Dr. Seed Physician ${pad(i)}`;
    const fee = 400 + (i % 8) * 150;
    const now = new Date(baseDate.getTime() + i * 60000).toISOString();

    items.push({
      PK: `DOCTOR#${doctorId}`,
      SK: 'PROFILE',
      GSI1PK: 'ENTITY#DOCTOR',
      GSI1SK: `${name.toLowerCase()}#${doctorId}`,
      GSI2PK: `SPECIALTY#${specialty.toLowerCase()}`,
      GSI2SK: `${String(fee).padStart(7, '0')}#${doctorId}`,
      entityType: 'Doctor',
      doctorId,
      userId: doctorId,
      name,
      nameLower: name.toLowerCase(),
      email: `doctor${i}@carelink-seed.example`,
      specialty,
      specialtyLower: specialty.toLowerCase(),
      qualification: 'MBBS, MD',
      experienceYears: 3 + (i % 20),
      consultationFeeInr: fee,
      bio: `Experienced ${specialty} specialist.`,
      clinicAddress: `CareLink Clinic Wing ${(i % 5) + 1}, Bengaluru`,
      active: true,
      searchLower: `${name.toLowerCase()} ${specialty.toLowerCase()} mbbs md`,
      createdAt: now,
      updatedAt: now,
    });

    for (const day of WEEKDAYS) {
      items.push({
        PK: `DOCTOR#${doctorId}`,
        SK: `AVAIL#${day}`,
        entityType: 'Availability',
        doctorId,
        dayOrDate: day,
        slots: DEFAULT_SLOTS,
        updatedAt: now,
      });
    }
  }

  // 2. 250 Patients + PatientProfiles (500 items)
  for (let i = 1; i <= 250; i += 1) {
    const userId = `seed-pat-${pad(i)}`;
    const email = `patient${i}@carelink-seed.example`;
    const now = new Date(baseDate.getTime() + i * 30000).toISOString();

    items.push({
      PK: `USER#${userId}`,
      SK: 'PROFILE',
      GSI1PK: `EMAIL#${email}`,
      GSI1SK: `USER#${userId}`,
      GSI2PK: 'ENTITY#USER',
      GSI2SK: `${now}#${userId}`,
      entityType: 'User',
      userId,
      email,
      name: `Patient Seed ${pad(i)}`,
      role: 'patient',
      phone: `+9198000${pad(i, 5)}`,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    });

    items.push({
      PK: `USER#${userId}`,
      SK: 'PATIENT_PROFILE',
      entityType: 'PatientProfile',
      userId,
      bloodGroup: ['O+', 'A+', 'B+', 'AB+'][i % 4],
      allergies: i % 5 === 0 ? 'Penicillin' : 'None',
      notes: 'Seeded patient record',
      updatedAt: now,
    });
  }

  // 3. 300 Appointments + 100 Prescriptions + 100 Payments + 50 AuditLogs (550 items)
  for (let i = 1; i <= 300; i += 1) {
    const apptId = `seed-appt-${pad(i)}`;
    const doctorIdx = ((i - 1) % 50) + 1;
    const patientIdx = ((i - 1) % 250) + 1;
    const doctorId = `seed-doc-${pad(doctorIdx)}`;
    const patientId = `seed-pat-${pad(patientIdx)}`;
    const dayOffset = i % 15;
    const slotDateObj = new Date(baseDate.getTime() + dayOffset * 86400000);
    const slotDate = slotDateObj.toISOString().slice(0, 10);
    const slotTime = DEFAULT_SLOTS[i % DEFAULT_SLOTS.length];
    const slotStartUtc = `${slotDate}T${slotTime}:00.000Z`;
    const status = STATUSES[i % STATUSES.length];

    items.push({
      PK: `APPT#${apptId}`,
      SK: 'META',
      GSI1PK: `PATIENT#${patientId}#APPTS`,
      GSI1SK: `${slotStartUtc}#${apptId}`,
      GSI2PK: `DOCTOR#${doctorId}#APPTS`,
      GSI2SK: `${slotStartUtc}#${apptId}`,
      GSI3PK: 'ENTITY#APPT',
      GSI3SK: `${slotDate}#${apptId}`,
      entityType: 'Appointment',
      appointmentId: apptId,
      patientId,
      doctorId,
      slotStartUtc,
      slotDate,
      status,
      reason: 'Routine consultation',
      createdAt: slotStartUtc,
      updatedAt: slotStartUtc,
    });

    if (i <= 100) {
      const prescId = `seed-presc-${pad(i)}`;
      items.push({
        PK: `APPT#${apptId}`,
        SK: `PRESC#${prescId}`,
        GSI1PK: `PATIENT#${patientId}#PRESCS`,
        GSI1SK: `${slotStartUtc}#${prescId}`,
        GSI2PK: `PRESC#${prescId}`,
        GSI2SK: 'META',
        entityType: 'Prescription',
        prescriptionId: prescId,
        appointmentId: apptId,
        doctorId,
        patientId,
        diagnosis: 'Seasonal viral fever',
        medications: [{ name: 'Paracetamol 500mg', dosage: '1 tab', frequency: 'BID', duration: '3 days' }],
        status: 'PUBLISHED',
        createdAt: slotStartUtc,
        publishedAt: slotStartUtc,
      });

      const payId = `seed-pay-${pad(i)}`;
      items.push({
        PK: `APPT#${apptId}`,
        SK: `PAYMENT#${payId}`,
        GSI1PK: `PATIENT#${patientId}#PAYMENTS`,
        GSI1SK: `${slotStartUtc}#${payId}`,
        GSI2PK: `RZP_ORDER#order_seed_${pad(i)}`,
        GSI2SK: 'META',
        GSI3PK: 'ENTITY#PAYMENT',
        GSI3SK: `${slotStartUtc}#${payId}`,
        entityType: 'Payment',
        paymentId: payId,
        appointmentId: apptId,
        patientId,
        doctorId,
        amountPaise: 50000,
        currency: 'INR',
        razorpayOrderId: `order_seed_${pad(i)}`,
        status: i % 10 === 0 ? 'FAILED' : 'PAID',
        createdAt: slotStartUtc,
        updatedAt: slotStartUtc,
      });
    }

    if (i <= 50) {
      const auditId = `seed-audit-${pad(i)}`;
      items.push({
        PK: 'ENTITY#AUDIT',
        SK: `${slotStartUtc}#${auditId}`,
        GSI1PK: `ACTOR#${patientId}#AUDIT`,
        GSI1SK: `${slotStartUtc}#${auditId}`,
        GSI2PK: `TARGET#${apptId}#AUDIT`,
        GSI2SK: `${slotStartUtc}#${auditId}`,
        entityType: 'AuditLog',
        auditId,
        actorId: patientId,
        actorRole: 'patient',
        action: 'APPOINTMENT_BOOK',
        targetType: 'Appointment',
        targetId: apptId,
        outcome: 'SUCCESS',
        createdAt: slotStartUtc,
      });
    }
  }

  return items;
}

async function seedDatabase({ tableName, region, dryRun = false }) {
  const items = buildSeedItems();
  if (dryRun) {
    return { totalItems: items.length, dryRun: true };
  }

  const { DynamoDBClient, DynamoDBDocumentClient, BatchWriteCommand } = loadDdbClients();
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
  const batchSize = 25;
  let written = 0;

  for (let i = 0; i < items.length; i += batchSize) {
    let requestItems = items.slice(i, i + batchSize).map((Item) => ({ PutRequest: { Item } }));
    let attempts = 0;

    while (requestItems.length > 0 && attempts < 5) {
      const res = await client.send(
        new BatchWriteCommand({
          RequestItems: { [tableName]: requestItems },
        })
      );
      const unprocessed = res.UnprocessedItems?.[tableName] || [];
      written += requestItems.length - unprocessed.length;
      requestItems = unprocessed;
      attempts += 1;
      if (requestItems.length > 0) {
        await new Promise((r) => setTimeout(r, 100 * attempts));
      }
    }
  }

  return { totalItems: items.length, written, dryRun: false };
}

if (require.main === module) {
  const dryRun = process.argv.includes('--dry-run');
  const tableName = process.env.TABLE_NAME || 'CareLinkTable-prod';
  const region = process.env.AWS_REGION || 'ap-south-1';

  seedDatabase({ tableName, region, dryRun })
    .then((summary) => {
      console.log(JSON.stringify(summary));
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { buildSeedItems, seedDatabase };
