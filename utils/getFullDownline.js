import UserModel from "../models/user.model.js";

export const getFullDownline = async (userId, userTreeCache = new Map()) => {
  if (userTreeCache.has(userId.toString())) {
    return userTreeCache.get(userId.toString());
  }

  const queue = [userId];
  const allMembers = new Set();

  while (queue.length > 0) {
    const currentId = queue.shift();
    const users = await UserModel.find(
      { sponserId: currentId },
      { _id: 1 }
    ).lean();

    for (const u of users) {
      if (!allMembers.has(u._id.toString())) {
        allMembers.add(u._id.toString());
        queue.push(u._id);
      }
    }
  }

  const downline = Array.from(allMembers);
  userTreeCache.set(userId.toString(), downline);
  return downline;
};
