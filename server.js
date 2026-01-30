const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = 3000;
const SECRET_KEY = 'your-secret-key-change-this-in-production';

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// Ensure uploads directory exists
if (!fs.existsSync('uploads')) {
    fs.mkdirSync('uploads');
}

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({ storage: storage });

// Admin credentials (in production, use database)
const ADMIN_CREDENTIALS = {
    username: 'admin',
    password: bcrypt.hashSync('admin123', 10) // Change this password!
};

// Middleware to verify JWT token
const verifyToken = (req, res, next) => {
    const token = req.headers['authorization']?.split(' ')[1];
    
    if (!token) {
        return res.status(403).json({ message: 'No token provided' });
    }
    
    jwt.verify(token, SECRET_KEY, (err, decoded) => {
        if (err) {
            return res.status(401).json({ message: 'Unauthorized' });
        }
        req.userId = decoded.id;
        next();
    });
};

// Admin login
app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body;
    
    if (username === ADMIN_CREDENTIALS.username && 
        bcrypt.compareSync(password, ADMIN_CREDENTIALS.password)) {
        
        const token = jwt.sign({ id: username }, SECRET_KEY, { expiresIn: '24h' });
        res.json({ success: true, token });
    } else {
        res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
});

// Get all exam files
app.get('/api/exams', (req, res) => {
    fs.readdir('uploads', (err, files) => {
        if (err) {
            return res.status(500).json({ message: 'Error reading files' });
        }
        
        const fileList = files.map(file => ({
            name: file,
            url: `http://localhost:${PORT}/uploads/${file}`,
            uploadDate: fs.statSync(path.join('uploads', file)).mtime
        }));
        
        res.json(fileList);
    });
});

// Upload exam file (admin only)
app.post('/api/admin/upload', verifyToken, upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
    }
    
    res.json({ 
        success: true, 
        message: 'File uploaded successfully',
        file: {
            name: req.file.filename,
            url: `http://localhost:${PORT}/uploads/${req.file.filename}`
        }
    });
});

// Delete exam file (admin only)
app.delete('/api/admin/delete/:filename', verifyToken, (req, res) => {
    const filename = req.params.filename;
    const filePath = path.join('uploads', filename);
    
    fs.unlink(filePath, (err) => {
        if (err) {
            return res.status(500).json({ message: 'Error deleting file' });
        }
        res.json({ success: true, message: 'File deleted successfully' });
    });
});

// Replace exam file (admin only)
app.put('/api/admin/replace/:filename', verifyToken, upload.single('file'), (req, res) => {
    const oldFilename = req.params.filename;
    const oldFilePath = path.join('uploads', oldFilename);
    
    // Delete old file
    fs.unlink(oldFilePath, (err) => {
        if (err) {
            return res.status(500).json({ message: 'Error replacing file' });
        }
        
        res.json({ 
            success: true, 
            message: 'File replaced successfully',
            file: {
                name: req.file.filename,
                url: `http://localhost:${PORT}/uploads/${req.file.filename}`
            }
        });
    });
});

app.listen(PORT, () => {
    console.log(`Backend server running on http://localhost:${PORT}`);
});
