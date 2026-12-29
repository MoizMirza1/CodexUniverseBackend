import app from './app';
import { env } from './config/env';

app.listen(env.PORT, () => {
  console.log(`Codex Universe Backend running on http://localhost:${env.PORT}/api/v1/health`);
});
