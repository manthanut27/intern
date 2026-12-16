const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { createApp } = require('./app');
const { startSlaCron } = require('./jobs/slaCron');

const PORT = Number(process.env.PORT || 5000);
const app = createApp();

startSlaCron();

app.listen(PORT, () => {
  console.log(`API server listening on http://localhost:${PORT}`);
});
