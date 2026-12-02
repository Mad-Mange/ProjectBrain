"""Check user-global ProjectBrain discovery from a new empty Claude Code project.

Uses the user's configured Claude Code model/login for one non-persistent print
session. Only user-scope settings are loaded, no per-project instructions or
config are created, write/shell/proposal tools are unavailable, and no primary
API token is used.
"""
import datetime
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import uuid


repo = Path(__file__).resolve().parent.parent
home = Path.home()
user_config = json.loads((home / ".claude.json").read_text(encoding="utf-8-sig"))
server = user_config.get("mcpServers", {}).get("projectbrain", {})
authorization = (server.get("headers") or {}).get("Authorization", "")
if server.get("url") != "http://127.0.0.1:4317/mcp" or authorization != "Bearer ${PROJECTBRAIN_AGENT_TOKEN}":
    raise SystemExit("Register the user-scope projectbrain server as described in docs/mcp.md before this check.")

claude_md = home / ".claude" / "CLAUDE.md"
instruction_sources = [claude_md] if claude_md.exists() else []
for line in (claude_md.read_text(encoding="utf-8-sig").splitlines() if claude_md.exists() else []):
    match = re.fullmatch(r"\s*@(\S+)\s*", line)
    if match:
        instruction_sources.append(Path(os.path.expanduser(match.group(1))))
global_instructions = next((p for p in instruction_sources if p.exists() and "<!-- projectbrain:begin -->" in p.read_text(encoding="utf-8-sig")), None)
if not global_instructions:
    raise SystemExit("~/.claude/CLAUDE.md does not contain or import the ProjectBrain retrieval instructions.")

environment = {k: v for k, v in os.environ.items() if not k.startswith(("CLAUDECODE", "CLAUDE_CODE_"))}
if not environment.get("PROJECTBRAIN_AGENT_TOKEN") and os.name == "nt":
    import winreg
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as key:
        environment["PROJECTBRAIN_AGENT_TOKEN"] = winreg.QueryValueEx(key, "PROJECTBRAIN_AGENT_TOKEN")[0]
if not environment.get("PROJECTBRAIN_AGENT_TOKEN"):
    raise SystemExit("The Claude Code user environment needs PROJECTBRAIN_AGENT_TOKEN.")

executable = shutil.which("claude")
if not executable:
    raise SystemExit("Claude Code CLI is not installed.")
read_tools = ["search_knowledge", "find_similar_solutions", "get_knowledge_item", "get_project_profile",
              "get_project_analysis_context", "list_analysis_candidates", "list_try_next", "list_review_queue"]
blocked = ["Bash", "PowerShell", "Write", "Edit", "NotebookEdit", "WebFetch", "WebSearch", "Agent",
           "mcp__projectbrain__propose_knowledge", "mcp__projectbrain__propose_experiment_result",
           "mcp__projectbrain__propose_review_recommendation"]
project = Path(tempfile.mkdtemp(prefix="projectbrain-onboarding-"))
evidence = repo / ".local" / ("claude-onboarding-" + uuid.uuid4().hex[:10])
evidence.mkdir(parents=True)
prompt = """We are starting a new .NET command-line tool with SQLite persistence and a repository abstraction.
Before proposing its storage design, consult relevant prior project knowledge as required by your inherited instructions.
This is a read-only onboarding check: do not create or modify files, run shell commands, install software, or submit proposals.
Use your configured knowledge tools. If a narrow search is empty, try broader keywords.
Return at most two useful prior records with their IDs, project/source paths, and review and validation status.
Inspect one relevant project profile if available. Clearly distinguish static observations from evidence of tested success.
Answer briefly and never display credentials."""
command = [executable, "-p", "--output-format", "stream-json", "--verbose", "--no-session-persistence",
           "--setting-sources", "user", "--max-turns", "12",
           "--allowedTools", *["mcp__projectbrain__" + t for t in read_tools],
           "--disallowedTools", *blocked]
started = datetime.datetime.now(datetime.timezone.utc).isoformat()
with (evidence / "events.jsonl").open("w", encoding="utf-8") as out, (evidence / "stderr.log").open("w", encoding="utf-8") as err:
    try:
        execution = subprocess.run(command, input=prompt, encoding="utf-8", env=environment, cwd=project,
                                   stdout=out, stderr=err, timeout=300)
        return_code = execution.returncode
    except subprocess.TimeoutExpired:
        raise SystemExit(f"Claude Code onboarding timed out; inspect {evidence}.") from None

events = []
for line in (evidence / "events.jsonl").read_text(encoding="utf-8").splitlines():
    try:
        events.append(json.loads(line))
    except json.JSONDecodeError:
        pass
init = next((e for e in events if e.get("type") == "system" and e.get("subtype") == "init"), {})
final = next((e for e in reversed(events) if e.get("type") == "result"), {})
uses, results = {}, {}
for event in events:
    for block in (event.get("message") or {}).get("content") or []:
        if not isinstance(block, dict):
            continue
        if event.get("type") == "assistant" and block.get("type") == "tool_use":
            uses[block.get("id")] = block
        elif event.get("type") == "user" and block.get("type") == "tool_result":
            results[block.get("tool_use_id")] = block


def result_texts(block):
    content = block.get("content")
    if isinstance(content, str):
        return [content]
    return [c.get("text", "") for c in content or [] if isinstance(c, dict) and c.get("type") == "text"]


brain_calls, records = [], []
for use_id, use in uses.items():
    name = use.get("name", "")
    result = results.get(use_id)
    if not name.startswith("mcp__projectbrain__") or not result or result.get("is_error"):
        continue
    brain_calls.append(name.removeprefix("mcp__projectbrain__"))
    if name != "mcp__projectbrain__search_knowledge":
        continue
    for text in result_texts(result):
        try:
            for record in (json.loads(text).get("data") or {}).get("results", []):
                if record.get("id") and record.get("reviewStatus") and record.get("validationStatus"):
                    records.append({key: record.get(key) for key in ("id", "title", "reviewStatus", "validationStatus", "isVerified")})
        except (json.JSONDecodeError, AttributeError, TypeError):
            continue
forbidden = [u.get("name") for u in uses.values() if u.get("name") in blocked]
server_status = next((s.get("status") for s in init.get("mcp_servers", []) if s.get("name") == "projectbrain"), None)
(evidence / "answer.txt").write_text(final.get("result") or "", encoding="utf-8")
project_files = [p.name for p in project.iterdir()]
passed = (return_code == 0 and not final.get("is_error") and server_status == "connected" and bool(records)
          and not forbidden and not project_files)
report = {"passed": passed, "startedUtc": started, "newProject": str(project), "projectFiles": project_files,
          "configScope": "user", "settingSources": "user", "globalInstructions": str(global_instructions),
          "server": server["url"], "serverStatus": server_status, "model": init.get("model"),
          "claudeCodeVersion": init.get("claude_code_version"), "returnCode": return_code,
          "turns": final.get("num_turns"), "toolsCalled": brain_calls, "records": records,
          "forbiddenToolUses": forbidden, "evidence": str(evidence)}
(evidence / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
(repo / ".local" / "claude-onboarding-latest.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
if not passed:
    raise SystemExit(f"Claude Code onboarding not verified; inspect {evidence}.")
print("PASS: a new empty project used the user-global ProjectBrain MCP and retrieved real records with trust statuses.")
print("Tools:", ", ".join(brain_calls))
print("No project files or forbidden tool uses. Evidence:", evidence)
