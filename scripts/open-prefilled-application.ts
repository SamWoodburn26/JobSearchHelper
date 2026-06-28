/**
 * Standalone script — opens a visible browser with the job application pre-filled.
 * Usage: npx tsx scripts/open-prefilled-application.ts <jobId> <userId>
 */
import { openPrefilledApplication } from "../src/lib/agents/application-filling-agent";

const jobId = process.argv[2];
const userId = process.argv[3];

if (!jobId || !userId) {
  console.error("Usage: npx tsx scripts/open-prefilled-application.ts <jobId> <userId>");
  process.exit(1);
}

openPrefilledApplication(jobId, userId)
  .then((result) => {
    console.log(result.message);
    process.exit(result.success ? 0 : 1);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
