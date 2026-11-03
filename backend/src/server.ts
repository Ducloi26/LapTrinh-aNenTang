import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import discoverRouter from './routes/discover';
import myMusicRouter from './routes/my-music.routes';

dotenv.config();

const app = express();

const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());

// API kiểm tra server
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Backend đang chạy',
  });
});

// API Discover
app.use('/api/discover', discoverRouter);

// API My Music
app.use('/api/my-music', myMusicRouter);

// Khởi động server
app.listen(PORT, () => {
  console.log(`Server đang chạy tại http://localhost:${PORT}`);
});
