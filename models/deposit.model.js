import mongoose from "mongoose";

const depositSchema = new mongoose.Schema({


    amount: {
        type: Number,
        required: true,
        min: 0,
    },

    createdAt: {
        type: Date,
        default: Date.now,
    }
});

const Deposit = mongoose.model("Deposit", depositSchema);
export default Deposit;
