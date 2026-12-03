// Login guards shared by every route module.
// Pages redirect to /login; JSON APIs answer 401 so the page script can redirect.

function requireLogin(req, res, next) {
  if (!req.session.user) return res.redirect('/login');
  next();
}

function requireApiLogin(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'Please log in.' });
  next();
}

function requireMusician(req, res, next) {
  if (req.session.user.user_type !== 'musician') return res.redirect('/discover');
  next();
}

module.exports = { requireLogin, requireApiLogin, requireMusician };
