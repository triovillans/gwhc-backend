import { ethers } from "ethers";
import { CustomError } from "./customError.js";
import Settings from "../models/settings.model.js";
import UsdtDeposit from "../models/usdtDeposit.model.js";
import Investment from "../models/investment.model.js";
import UserModel from "../models/user.model.js";
import { MIN_DEPOSIT } from "./planConfig.js";

// USDT (BEP20) deposit check on BSC. The amount always comes from the chain,
// never from the client.
// One key switches everything: BSC_NETWORK=testnet → BSC testnet chain, RPC,
// explorer and testnet USDT. The frontend reads this from /plan-config and follows.
// Optional overrides: USDT_CONTRACT (token), BSC_RPC_URL (RPC).
const TESTNET = String(process.env.BSC_NETWORK || "").trim().toLowerCase() === "testnet";
export const BSC = TESTNET
  ? { chainId: 97, rpc: "https://data-seed-prebsc-1-s1.bnbchain.org:8545", explorer: "https://testnet.bscscan.com", testnet: true }
  : { chainId: 56, rpc: "https://bsc-dataseed.binance.org", explorer: "https://bscscan.com", testnet: false };
// Mainnet: Binance-Peg BSC-USD. Testnet: "USDT Token" test token. Both use 18 decimals.
const DEFAULT_USDT = TESTNET ? "0xEb372Ab6dd0957C70517E1d02388235422a7E86B" : "0x55d398326f99059fF775485246999027B3197955";
export const USDT_BSC = process.env.USDT_CONTRACT || DEFAULT_USDT;
export const USDT_DECIMALS = 18;
console.log(`[bsc] ${TESTNET ? "TESTNET (chain 97)" : "MAINNET (chain 56)"} · USDT ${USDT_BSC}`);
export const DEPOSIT_CONFIRMATIONS = 3;

const TRANSFER_TOPIC = ethers.id("Transfer(address,address,uint256)");
let defaultProvider;
const getProvider = () =>
  (defaultProvider ??= new ethers.JsonRpcProvider(process.env.BSC_RPC_URL || BSC.rpc, BSC.chainId, {
    staticNetwork: true,
  }));

const checksum = (addr) => (addr && ethers.isAddress(addr) ? ethers.getAddress(addr) : null);

// Address set by admin; .env DEPOSIT_ADDRESS is the fallback
export const getDepositAddress = async () => {
  const settings = await Settings.findOne({}, "depositAddress").lean();
  return checksum(settings?.depositAddress) || checksum(process.env.DEPOSIT_ADDRESS);
};

export const isTxHash = (hash) => /^0x[0-9a-fA-F]{64}$/.test(hash || "");

// A tx hash can be used once: either as a deposit or as a direct investment
export const isTxUsed = async (txHash) =>
  !!((await UsdtDeposit.exists({ txHash })) || (await Investment.exists({ txResponse: txHash })));

// → { amount, from, to } or throws CustomError
export const verifyUsdtDeposit = async (txHash, provider = getProvider()) => {
  const depositAddress = await getDepositAddress();
  if (!depositAddress) throw new CustomError("Deposit address not configured", 500);
  if (!isTxHash(txHash)) throw new CustomError("Invalid transaction hash", 400);

  const receipt = await provider.getTransactionReceipt(txHash);
  if (!receipt) throw new CustomError("Transaction not found on BSC yet. Please retry in a minute.", 404);
  if (receipt.status !== 1) throw new CustomError("Transaction failed on BSC", 400);

  const confirmations = await receipt.confirmations();
  if (confirmations < DEPOSIT_CONFIRMATIONS)
    throw new CustomError("Waiting for BSC confirmations. Please retry in a few seconds.", 425);

  const toTopic = ethers.zeroPadValue(depositAddress, 32).toLowerCase();
  let value = 0n;
  let from = null;
  for (const log of receipt.logs) {
    if (
      log.address.toLowerCase() === USDT_BSC.toLowerCase() &&
      log.topics[0] === TRANSFER_TOPIC &&
      log.topics[2]?.toLowerCase() === toTopic
    ) {
      value += BigInt(log.data);
      from = ethers.getAddress(ethers.dataSlice(log.topics[1], 12));
    }
  }

  if (value === 0n) throw new CustomError("No USDT transfer to the deposit address in this transaction", 400);

  return { amount: Number(ethers.formatUnits(value, USDT_DECIMALS)), from, to: depositAddress };
};

// QR deposit: verify the payment and credit it to the user's Package Wallet.
// The unique txHash index makes a double credit impossible.
export const creditUsdtDeposit = async (userId, rawHash, provider) => {
  const txHash = String(rawHash || "").trim().toLowerCase();
  if (!isTxHash(txHash)) throw new CustomError("Invalid transaction hash", 400);
  if (await isTxUsed(txHash)) throw new CustomError("This transaction is already used", 409);

  const { amount, from, to } = await verifyUsdtDeposit(txHash, provider);
  if (amount < MIN_DEPOSIT) throw new CustomError(`Minimum deposit is $${MIN_DEPOSIT}`, 400);

  let deposit;
  try {
    deposit = await UsdtDeposit.create({ userId, txHash, amount, fromAddress: from, toAddress: to });
  } catch (err) {
    if (err?.code === 11000) throw new CustomError("This transaction is already used", 409);
    throw err;
  }

  await UserModel.updateOne({ _id: userId }, { $inc: { packageWallet: amount } });
  deposit.status = "credited";
  await deposit.save();
  return deposit;
};
