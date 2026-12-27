const { askMatchQuestion } = require('../ai/askMatchService');
const { sanitizeText } = require('../utils/sanitize');
const { AppError } = require('../utils/errors');

const askMatch = async (req, res, next) => {
  try {
    const question = sanitizeText(req.body.question, 400);
    if (!question) {
      return next(new AppError(400, 'Please enter a question about the match.'));
    }

    const result = await askMatchQuestion(req.params.id, question);
    res.status(200).json({
      answer: result.answer,
      source: result.source,
      grounded: result.grounded,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { askMatch };
