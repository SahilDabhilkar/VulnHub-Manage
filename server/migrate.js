require('dotenv').config({ path: '../.env' });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const result = await prisma.$executeRawUnsafe("UPDATE vulnerabilities SET status = 'closed' WHERE status = 'resolved'");
  console.log('Updated ' + result + ' vulnerabilities.');
}
main().catch(console.error).finally(() => prisma.$disconnect());
