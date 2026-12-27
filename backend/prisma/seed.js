require('dotenv').config();
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const INDIA_BATTERS = [
  'Rohit Sharma',
  'Yashasvi Jaiswal',
  'Virat Kohli',
  'Suryakumar Yadav',
  'Rishabh Pant',
  'Hardik Pandya',
  'Ravindra Jadeja',
  'Axar Patel',
  'Kuldeep Yadav',
  'Jasprit Bumrah',
  'Arshdeep Singh',
];

const AUSTRALIA_BATTERS = [
  'Travis Head',
  'David Warner',
  'Mitchell Marsh',
  'Glenn Maxwell',
  'Marcus Stoinis',
  'Josh Inglis',
  'Tim David',
  'Pat Cummins',
  'Mitchell Starc',
  'Adam Zampa',
  'Josh Hazlewood',
];

const INDIA_BOWLERS = [
  'Jasprit Bumrah',
  'Arshdeep Singh',
  'Hardik Pandya',
  'Kuldeep Yadav',
  'Axar Patel',
  'Ravindra Jadeja',
];

const AUSTRALIA_BOWLERS = [
  'Mitchell Starc',
  'Josh Hazlewood',
  'Pat Cummins',
  'Adam Zampa',
  'Marcus Stoinis',
  'Glenn Maxwell',
];

async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase().trim();
  const password = process.env.SEED_ADMIN_PASSWORD;
  const name = process.env.SEED_ADMIN_NAME || 'Krikbuzz Admin';

  if (!password) {
    console.warn('[seed] SEED_ADMIN_PASSWORD is not set — skipping admin account creation.');
    console.warn('[seed] Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in backend/.env to seed an admin user.');
    return;
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`[seed] Admin account already exists: ${email}`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
      role: 'admin',
    },
  });
  console.log(`[seed] Created admin account: ${email}`);
}

async function seedDemoMatch() {
  const matchId = process.env.DEMO_MATCH_ID || 'demo';

  const existing = await prisma.match.findUnique({ where: { id: matchId } });
  if (existing) {
    console.log(`[seed] Demo match "${matchId}" already exists (cycle ${existing.cycleNumber}, nextSeq ${existing.nextSeq}).`);
    return existing;
  }

  const match = await prisma.$transaction(async (tx) => {
    const created = await tx.match.create({
      data: {
        id: matchId,
        title: 'India vs Australia',
        teamA: 'India',
        teamB: 'Australia',
        teamAShort: 'IND',
        teamBShort: 'AUS',
        format: 'T20',
        venue: 'Melbourne Cricket Ground, Melbourne',
        oversLimit: 20,
        status: 'live',
        currentInnings: 1,
        currentOver: 1,
        currentBall: 0,
        nextSeq: 1,
        cycleNumber: 1,
        isDemo: true,
        simulatorEnabled: true,
      },
    });

    await tx.innings.create({
      data: {
        matchId,
        cycle: 1,
        number: 1,
        battingTeam: 'India',
        bowlingTeam: 'Australia',
        status: 'in_progress',
      },
    });

    await tx.batter.createMany({
      data: INDIA_BATTERS.map((name, idx) => ({
        matchId,
        cycle: 1,
        inningsNumber: 1,
        name,
        order: idx + 1,
        isAtCrease: idx < 2,
        isOnStrike: idx === 0,
      })),
    });

    await tx.bowler.createMany({
      data: AUSTRALIA_BOWLERS.map((name, idx) => ({
        matchId,
        cycle: 1,
        inningsNumber: 1,
        name,
        isBowling: idx === 0,
      })),
    });

    return created;
  });

  console.log(`[seed] Created live demo match "${match.id}" (India vs Australia).`);
  return match;
}

async function main() {
  console.log('[seed] Starting Krikbuzz Live database seed...');
  await seedAdmin();
  await seedDemoMatch();
  console.log('[seed] Seed complete.');
}

main()
  .catch((err) => {
    console.error('[seed] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

module.exports = {
  INDIA_BATTERS,
  AUSTRALIA_BATTERS,
  INDIA_BOWLERS,
  AUSTRALIA_BOWLERS,
};
