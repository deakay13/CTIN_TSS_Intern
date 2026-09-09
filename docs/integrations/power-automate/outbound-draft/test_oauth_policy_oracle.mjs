// Offline differential oracle: canonical gateway policies, in-memory SharePoint records.
import { authorizeTicket } from '../../../../server/ticketCommunication/permissions.mjs';
let input = '';
for await (const chunk of process.stdin) input += chunk;
const cases = JSON.parse(input);
const results = [];
for (const fixture of cases) {
  const sp = {
    all: async name => fixture.data[name],
    item: async (name, id) => fixture.data[name].find(row => row.Id === id),
  };
  try {
    await authorizeTicket(sp, fixture.email, fixture.ticketId, fixture.command);
    results.push(true);
  } catch {
    results.push(false);
  }
}
process.stdout.write(JSON.stringify(results));
