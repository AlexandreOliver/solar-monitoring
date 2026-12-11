import app from './app';
import { initDatabase } from './infra/database';
import { syncAllInverterFollowups } from './infra/repositories/followups.repository';

const PORT = process.env.PORT || 4000;

initDatabase();
syncAllInverterFollowups();

app.listen(PORT, () => {
  console.log(`Solar Monitoring API running on http://localhost:${PORT}`);
});
