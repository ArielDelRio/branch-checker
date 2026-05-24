function determineAction({ ahead_by, behind_by, qaAheadOfProd, hasRelease }) {
  if (!hasRelease) {
    return "📌 Action: Create first production release";
  }

  if (ahead_by > 0 && behind_by > 0) {
    return "📌 Action: Resolve divergence";
  }

  if (ahead_by > 0 && behind_by === 0) {
    return "📌 Action: Merge master into QA";
  }

  if (behind_by > 0 && ahead_by === 0) {
    return "📌 Action: Merge QA into master";
  }

  if (ahead_by === 0 && behind_by === 0 && qaAheadOfProd > 0) {
    return "📌 Action: Ready to release";
  }

  if (qaAheadOfProd > 0) {
    return "📌 Action: Update production";
  }

  return "📌 Action: No action required";
}

module.exports = determineAction;
