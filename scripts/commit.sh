#!/bin/sh
# Local commit with a neutral author, so no personal address ends up in history.
git add -A && git -c user.name="LibKit" -c user.email="noreply@localhost" commit -q -m "$1" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>" && git log --oneline -1
