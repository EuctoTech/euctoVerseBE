// app.js
import express from 'express';
import morgan from './src/configs/morgan.js';
import logger from './src/configs/loggers.js';
import mongoose from 'mongoose'; // Import MongoClient from 'mongodb'
import config from './src/configs/config.js';
import courseRouter from './src/routers/courseRoute.js';
import adminCourseRouter from './src/routers/adminCourseRoute.js';
import cors from 'cors';
import webinarRouter from './src/routers/WebinarRoute.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(morgan.errorHandler);
app.use(morgan.successHandler);

const allowedOrigins = [
    'http://localhost:2999',
    'http://localhost:2998',
    'https://admin.euctoverse.com',
    'https://stage.euctoverse.com'
];

const corsOptions = {
    origin: function (origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    },
    optionsSuccessStatus: 200
};

//app.use(cors(corsOptions));
app.use(cors());

app.use(express.json());
app.get('/', (req, res) => {
  res.send('I am working');
});


app.get('/stream', (req, res) => {
    res.send('I am working');
  });
  
app.use("/", courseRouter);
app.use("/admin", adminCourseRouter);
app.use("/webinar", webinarRouter);

mongoose.connect(config.mongoDbUri).then(() => {
    console.log('Connected to MongoDB');
    app.listen(PORT, () => {
        console.log(`Server is running on http://localhost:${PORT}`);
    });
}).catch(err => {
    console.error('Failed to connect to MongoDB', err);
});
