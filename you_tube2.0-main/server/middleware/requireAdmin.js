
const requireAdmin = (req, res, next) => {
  if (!req.authUser) {
    return res.status(401).json({
      message: "Authentication required.",
    });
  }

  if (req.authUser.role !== "admin") {
    return res.status(403).json({
      message: "Administrator access required.",
    });
  }

  next();
};

export default requireAdmin;
