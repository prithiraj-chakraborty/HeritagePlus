module.exports.isLoggedin = (req, res, next) => {
    if (!req.isAuthenticated()) {
        req.flash('error', 'You must be signed in first!');
        return res.redirect('/login');
    }
    next();
};


module.exports.isAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
        req.flash('error', 'You do not have permission to perform this action!');
        return res.redirect('/');
    }
    next();
};