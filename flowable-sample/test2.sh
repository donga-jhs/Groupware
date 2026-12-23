#!/usr/bin/env bash
# One agreer rejects -> the other agreement task must disappear and the doc goes back to the drafter
set -e
B=http://localhost:8910/api/approval
tid() { curl -s "$B/tasks/$1" | sed 's/.*"taskId":"\([^"]*\)".*/\1/'; }

PID=$(curl -s -X POST $B/draft -H 'Content-Type: application/json;charset=UTF-8' \
  --data-binary @draft.json | sed 's/.*"processInstanceId":"\([^"]*\)".*/\1/')
curl -s -X POST "$B/tasks/$(tid kim)/approve" >/dev/null
echo "before : lee=$(curl -s $B/tasks/lee | grep -c taskId) park=$(curl -s $B/tasks/park | grep -c taskId)"
curl -s -X POST "$B/tasks/$(tid lee)/reject?comment=budget-over" >/dev/null
echo "after  : park inbox = $(curl -s $B/tasks/park)"
echo "         hong inbox = $(curl -s $B/tasks/hong)"
echo "         choi inbox = $(curl -s $B/tasks/choi)"
