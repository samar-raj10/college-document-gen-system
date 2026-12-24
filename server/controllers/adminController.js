const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Role = require("../models/Role");
const DocumentRequest = require("../models/DocumentRequest");
const {
  CACHE_TTL_SECONDS,
  getOrSetCache,
  invalidateCacheKeys,
} = require("../utils/cache");
const {
  ensureRole,
  formatRole,
  normalizeRoleKey,
  renameRoleAndAssignments,
  roleExists,
} = require("../utils/roleService");

const formatUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  department: user.department,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const listUsers = async (req, res) => {
  try {
    const users = await getOrSetCache("admin:users", CACHE_TTL_SECONDS, () =>
      User.find().select("-password").sort({ createdAt: -1 }).then((results) =>
        results.map(formatUser),
      ),
    );
    return res.json(users);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const createUser = async (req, res) => {
  try {
    const { name, email, password, role, department } = req.body;
    const roleKey = normalizeRoleKey(role || "");

    if (!(await roleExists(roleKey))) {
      return res
        .status(400)
        .json({
          message: "Role does not exist. Create the role before assigning it.",
        });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      role: roleKey,
      department,
    });

    await invalidateCacheKeys("admin:users");
    return res.status(201).json({ user: formatUser(user) });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const updateUserRole = async (req, res) => {
  try {
    const roleKey = normalizeRoleKey(req.body.role || "");

    if (!(await roleExists(roleKey))) {
      return res.status(400).json({ message: "Role does not exist" });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const previousRole = user.role;
    user.role = roleKey;
    await user.save();

    await invalidateCacheKeys(
      "admin:users",
      `session:user:${user._id}`,
      `requests:assigned:${previousRole}`,
      `requests:assigned:${roleKey}`,
    );
    return res.json({ user: formatUser(user) });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const listRoles = async (req, res) => {
  try {
    const roles = await getOrSetCache("admin:roles", CACHE_TTL_SECONDS, () =>
      Role.find().sort({ name: 1 }).then((results) => results.map(formatRole)),
    );
    return res.json(roles);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const createRole = async (req, res) => {
  try {
    const { name } = req.body;
    const role = await ensureRole(name || "");
    await invalidateCacheKeys("admin:roles");
    return res.status(201).json({ role: formatRole(role) });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};

const renameRole = async (req, res) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) {
      return res.status(404).json({ message: "Role not found" });
    }

    if (role.isSystem) {
      return res
        .status(400)
        .json({ message: "System roles cannot be renamed" });
    }

    const [affectedUserIds, affectedStudentIds] = await Promise.all([
      User.distinct("_id", { role: role.key }),
      DocumentRequest.distinct("student", {
        $or: [
          { assignedToRole: role.key },
          { "workflow.role": role.key },
        ],
      }),
    ]);
    const previousKey = role.key;
    const updatedRole = await renameRoleAndAssignments(
      role,
      req.body.name || "",
    );
    const affectedSessionKeys = affectedUserIds.map(
      (userId) => `session:user:${userId}`,
    );
    const affectedRequestKeys = affectedStudentIds.flatMap((studentId) => [
      `requests:my:${studentId}`,
      `requests:vault:${studentId}`,
    ]);
    await invalidateCacheKeys(
      "admin:users",
      "admin:roles",
      "requests:assigned:admin",
      `requests:assigned:${previousKey}`,
      `requests:assigned:${updatedRole.key}`,
      ...affectedSessionKeys,
      ...affectedRequestKeys,
    );
    return res.json({ role: formatRole(updatedRole) });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};

const deleteRole = async (req, res) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) {
      return res.status(404).json({ message: "Role not found" });
    }

    if (role.isSystem) {
      return res
        .status(400)
        .json({ message: "System roles cannot be deleted" });
    }

    const assignedUsers = await User.countDocuments({ role: role.key });
    if (assignedUsers > 0) {
      return res
        .status(400)
        .json({ message: "Role is assigned to users and cannot be deleted" });
    }

    const assignedRequests = await DocumentRequest.countDocuments({
      $or: [{ assignedToRole: role.key }, { "workflow.role": role.key }],
    });
    if (assignedRequests > 0) {
      return res
        .status(400)
        .json({
          message:
            "Role is assigned to document requests and cannot be deleted",
        });
    }

    await role.deleteOne();
    await invalidateCacheKeys("admin:roles");
    return res.json({ message: "Role deleted" });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  listUsers,
  createUser,
  updateUserRole,
  listRoles,
  createRole,
  renameRole,
  deleteRole,
};
