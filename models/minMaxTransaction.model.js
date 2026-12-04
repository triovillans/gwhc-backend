import mongoose from "mongoose";
const minMaxTransactionSchema = new mongoose.Schema({
    minTransaction: {
        type: Number,
        default: 10,
    },
    maxTransaction: {
        type: Number,
        default: 100,
    },
});
const MinMaxTransaction = mongoose.model("MinMaxTransaction", minMaxTransactionSchema);
export default MinMaxTransaction;