import express from 'express';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import 'dotenv/config';

const app = express();

// Middleware first
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/auth', authRoutes);



//mongoose.connect('mongodb+srv://srishayi04:sn6pQ5fYtUe6ZRmG@cluster2.10w1hnw.mongodb.net/?retryWrites=true&w=majority&appName=Cluster2')

//.then(() => console.log('MongoDB connected'))
//.catch(err => console.error('MongoDB connection error:', err));

//const authRoutes = require('./routes/auth');
//app.use('/auth',authRoutes);




app.use(express.json());

//app.use('/api/auth', authRoutes);

// 404
app.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } }));

 const PORT = process.env.PORT || 8080;
 app.listen(PORT, () => {
  console.log(`[server] listening on :${PORT}`);
});


console.log(process.env.JWT_ACCESS_SECRET);
console.log(process.env.JWT_REFRESH_SECRET);
console.log(process.env.ACCESS_TOKEN_TTL);
console.log(process.env.REFRESH_TOKEN_TTL);

console.log('Connecting to DB:', process.env.MONGO_URI);
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));


// connectDB(process.env.MONGO_URI).then(() => {
//   app.listen(PORT, () => console.log(`[server] listening on :${PORT}`));
// }).catch(err => {
//   console.error('[db] connection error:', err.message);
//   process.exit(1);
// });
