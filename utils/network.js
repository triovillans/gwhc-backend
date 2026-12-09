import mongoose from "mongoose";
import UserModel from "../models/user.model.js";
import Investment from "../models/investment.model.js";

// asOf: only packages bought before that time (volume at a past date)
const sumInvestments = async (userIds, asOf = null) => {
  const match = { status: { $ne: "cancelled" } };
  if (userIds) match.userId = { $in: userIds };
  if (asOf) match.createdAt = { $lt: asOf };
  const rows = await Investment.aggregate([
    { $match: match },
    { $group: { _id: "$userId", total: { $sum: "$investmentAmount" } } },
  ]);
  return new Map(rows.map((s) => [String(s._id), s.total]));
};

// Builds the sponsor tree in memory.
// stats(userId) → {
//   activeDirects, team (active members in downline),
//   total (downline business), power (biggest leg), weak (other legs)
// }
const buildNetwork = (users, selfBiz) => {
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const children = new Map();
  const roots = [];

  for (const u of users) {
    const parent = u.sponserId && String(u.sponserId);
    if (parent && byId.has(parent)) {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(String(u._id));
    } else {
      roots.push(String(u._id));
    }
  }

  // Top-down order, then fold totals bottom-up
  const order = [];
  const seen = new Set();
  const stack = [...roots];
  while (stack.length) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    order.push(id);
    for (const c of children.get(id) ?? []) stack.push(c);
  }

  const teamBiz = new Map();
  const teamCount = new Map();
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    let biz = 0;
    let count = 0;
    for (const c of children.get(id) ?? []) {
      biz += (selfBiz.get(c) ?? 0) + (teamBiz.get(c) ?? 0);
      count += (byId.get(c).isVerified ? 1 : 0) + (teamCount.get(c) ?? 0);
    }
    teamBiz.set(id, biz);
    teamCount.set(id, count);
  }

  const legBusiness = (id) => (selfBiz.get(id) ?? 0) + (teamBiz.get(id) ?? 0);

  const cache = new Map();
  const stats = (userId) => {
    const id = String(userId);
    if (cache.has(id)) return cache.get(id);

    const directs = children.get(id) ?? [];
    const legs = directs.map(legBusiness);
    const total = legs.reduce((a, b) => a + b, 0);
    const power = legs.length ? Math.max(...legs) : 0;

    const result = {
      activeDirects: directs.filter((c) => byId.get(c).isVerified).length,
      team: teamCount.get(id) ?? 0,
      total,
      power,
      weak: total - power,
    };
    cache.set(id, result);
    return result;
  };

  // Each direct of a user is one leg: [{ id, business }] (biggest first)
  const legsOf = (userId) =>
    (children.get(String(userId)) ?? [])
      .map((id) => ({ id, business: legBusiness(id) }))
      .sort((a, b) => b.business - a.business);

  return { byId, stats, legsOf, selfBiz };
};

// Whole network — used by the daily ROI, reward and salary crons.
// asOf: business as it was at that time.
export const loadNetwork = async ({ asOf = null } = {}) => {
  const [users, selfBiz] = await Promise.all([
    UserModel.find({}, "_id sponserId isVerified rank").lean(),
    sumInvestments(null, asOf),
  ]);
  return buildNetwork(users, selfBiz);
};

// One user's downline in a single $graphLookup (depth 0 = directs), for API
// requests: stats, legs and the flat team list.
export const loadUserTeam = async (userId, { asOf = null } = {}) => {
  const [root] = await UserModel.aggregate([
    { $match: { _id: new mongoose.Types.ObjectId(String(userId)) } },
    {
      $graphLookup: {
        from: UserModel.collection.name,
        startWith: "$_id",
        connectFromField: "_id",
        connectToField: "sponserId",
        as: "team",
        depthField: "depth",
      },
    },
    {
      $project: {
        sponserId: 1,
        isVerified: 1,
        "team._id": 1,
        "team.sponserId": 1,
        "team.isVerified": 1,
        "team.name": 1,
        "team.username": 1,
        "team.totalInvestment": 1,
        "team.createdAt": 1,
        "team.depth": 1,
      },
    },
  ]);
  if (!root) return null;

  const users = [{ ...root, sponserId: null, team: undefined }, ...root.team];
  const selfBiz = await sumInvestments(root.team.map((u) => u._id), asOf);
  const network = buildNetwork(users, selfBiz);
  return { network, root, team: root.team, stats: network.stats(root._id) };
};

export const loadUserStats = async (userId) =>
  (await loadUserTeam(userId))?.stats ?? { activeDirects: 0, team: 0, total: 0, power: 0, weak: 0 };
