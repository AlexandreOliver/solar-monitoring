import app from './app';
import { initDatabase } from './infra/database';

const PORT = process.env.PORT || 4000;

initDatabase();

app.listen(PORT, () => {
  console.log(`Solar Monitoring API running on http://localhost:${PORT}`);
});
