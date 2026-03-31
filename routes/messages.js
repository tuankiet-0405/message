var express = require("express");
var router = express.Router();
let Message = require("../schemas/messages");
let { CheckLogin } = require('../utils/authHandler');
let userModel = require("../schemas/users");

// (Hỗ trợ Test) Lấy danh sách toàn bộ Users để copy ID trải nghiệm chat
router.get("/users", CheckLogin, async function (req, res, next) {
    try {
        let users = await userModel.find({ isDeleted: false }, "_id username fullName email avatarUrl");
        res.status(200).json(users);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Lấy message cuối cùng của mỗi user mà user hiện tại nhắn tin hoặc user khác nhắn cho
router.get("/", CheckLogin, async function (req, res, next) {
    try {
        const currentUserID = req.user._id;
        
        const latestMessages = await Message.aggregate([
            {
                $match: {
                    $or: [
                        { from: currentUserID },
                        { to: currentUserID }
                    ],
                    isDeleted: { $ne: true }
                }
            },
            {
                $sort: { createdAt: -1 }
            },
            {
                $group: {
                    _id: {
                        $cond: {
                            if: { $eq: ["$from", currentUserID] },
                            then: "$to",
                            else: "$from"
                        }
                    },
                    lastMessage: { $first: "$$ROOT" }
                }
            },
            {
                $lookup: {
                    from: "users",
                    localField: "_id",
                    foreignField: "_id",
                    as: "userInfo"
                }
            },
            {
                $unwind: "$userInfo"
            },
            {
                $project: {
                    _id: 0,
                    user: {
                        _id: "$userInfo._id",
                        username: "$userInfo.username",
                        fullName: "$userInfo.fullName",
                        avatarUrl: "$userInfo.avatarUrl"
                    },
                    message: "$lastMessage"
                }
            },
            {
                $sort: { "message.createdAt": -1 }
            }
        ]);
        
        res.status(200).json(latestMessages);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Lấy toàn toàn bộ message from: user hiện tại, to: userID và from: userID và to: user hiện tại
router.get("/:userID", CheckLogin, async function (req, res, next) {
    try {
        const userID = req.params.userID;
        const currentUserID = req.user._id;

        const messages = await Message.find({
            $or: [
                { from: currentUserID, to: userID },
                { from: userID, to: currentUserID }
            ],
            isDeleted: false
        }).sort({ createdAt: 1 })
          .populate('from', '_id username fullName avatarUrl')
          .populate('to', '_id username fullName avatarUrl');

        res.status(200).json(messages);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Post nội dung
router.post("/", CheckLogin, async function (req, res, next) {
    try {
        const currentUserID = req.user._id;
        const { to, type, text } = req.body;
        
        // Theo yêu cầu: nếu có chứa file thì type là file, text là path dẫn đến file
        // nếu là text thì type là text và text là nội dung gửi
        let messageType = (type === 'file') ? 'file' : 'text';

        const newMessage = new Message({
            from: currentUserID,
            to: to,
            messageContent: {
                type: messageType,
                text: text
            }
        });

        await newMessage.save();
        res.status(201).json(newMessage);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
