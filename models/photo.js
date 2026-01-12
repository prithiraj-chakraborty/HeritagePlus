const mongoose = require('mongoose');
const User = require('./user');

const photoSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    originalPhotoUrl: {
        type: String,
        required: true
    },
    restoredPhotoUrl: {
        type: String
    },
    status: {
        type: String,
        enum: ['pending', 'restored'],
        default: 'pending'
    },
    uploadedAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('Photo', photoSchema);
