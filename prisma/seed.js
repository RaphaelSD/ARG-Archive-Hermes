// Populate the demo catalog without deleting sessions, purchases or saved games.
const { PrismaClient } = require('@prisma/client');
const demo = require('../content/cases/case-001/case.json');
const prisma = new PrismaClient();

async function main() {
  const season = await prisma.season.upsert({
    where: { slug: 'season-1' },
    create: { slug: 'season-1', title: 'Сезон 1' },
    update: { slug: 'season-1' },
  });
  const metadata = { number: 'Дело №001', title: demo.title, description: demo.summary };
  await prisma.case.upsert({
    where: { slug: demo.id },
    create: { ...metadata, slug: demo.id, seasonId: season.id, order: 1, status: 'unlocked' },
    update: metadata,
  });
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
