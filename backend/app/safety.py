from urllib.parse import urlsplit
import re
from .models import Plan, Step

# Word-boundary patterns for sensitive / irreversible actions across EN / Hinglish / Hindi
SENSITIVE_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(purchase|buy|checkout|order|pay|payment|kharido|kharidna|book\s+now|place\s+order)\b", re.I),
     "Purchasing, checkout, or payment action requires your confirmation."),
    (re.compile(r"\b(send\s+email|send\s+mail|send\s+message|send\s+dm|send\s+whatsapp|email\s+bhejo|message\s+bhejo|mail\s+bhejo|bhejo|post\s+tweet|publish)\b", re.I),
     "Sending an email, message, or public post requires your confirmation."),
    (re.compile(r"\b(submit|submit\s+form|form\s+submit|place\s+bid)\b", re.I),
     "Submitting a form requires your confirmation."),
    (re.compile(r"\b(apply|easy\s+apply|submit\s+application|job\s+apply|aavedan)\b", re.I),
     "Applying for a job or submitting an application requires your confirmation."),
    (re.compile(r"\b(delete|erase|remove\s+account|delete\s+account|hatao|mita\s*do|unsubscribe|cancel\s+subscription|deactivate)\b", re.I),
     "Deleting data or modifying account status requires your confirmation."),
    (re.compile(r"\b(login|log\s+in|sign\s+in|password|credential|otp|bank\s+transfer|transfer\s+money)\b", re.I),
     "Entering credentials, logging in, or financial transfer requires your confirmation."),
]

# Actions that are strictly read-only / safe browsing
SAFE_ONLY_ACTIONS = {"open_url", "new_tab", "switch_tab", "close_tab", "list_tabs", "search", "scroll", "wait", "go_back", "go_forward", "reload", "extract_text", "summarize_page"}


def detect_sensitive_reason(text: str) -> str | None:
    """Return a human-readable confirmation reason if text matches sensitive patterns."""
    if not text:
        return None
    if re.search("भेज|खरीद|भुगतान|हटाओ|मिटा|सबमिट|आवेदन|पासवर्ड|लॉगिन", text):
        return "Please confirm this potentially sensitive action."
    for pattern, reason in SENSITIVE_PATTERNS:
        if pattern.search(text):
            return reason
    return None


def is_sensitive(step: Step) -> bool:
    """Check whether an individual step represents a potentially sensitive action."""
    if step.action.value in {"open_url", "new_tab"} and step.args.get("url"):
        try:
            url = urlsplit(str(step.args["url"]))
            if url.path not in ("", "/") or url.query or url.fragment:
                return True
        except ValueError:
            return True
    if step.sensitive or step.action.value in {"click", "type_text", "press_key", "reload", "go_forward", "go_back"}:
        return True
    combined = f"{step.description} {step.args}"
    reason = detect_sensitive_reason(combined)
    if reason is None:
        return False
    # Do not falsely flag pure search/open_url unless args/description explicitly request submit/pay/send/delete/apply
    if step.action.value == "search" and not re.search(r"\b(apply|buy|purchase|delete|send|submit|pay|login)\b", step.description, re.I):
        return False
    return True


def evaluate_plan_safety(plan: Plan, original_command: str = "") -> Plan:
    """Annotate a Plan with safety confirmation flags if any step or command is sensitive."""
    reasons: list[str] = []

    cmd_reason = detect_sensitive_reason(original_command)
    # Only flag command-level if it isn't purely a search query like "search python jobs" (already safe)
    if cmd_reason:
        reasons.append(cmd_reason)

    for step in plan.steps:
        if is_sensitive(step):
            step.sensitive = True
            step_reason = detect_sensitive_reason(f"{step.description} {step.args}")
            if step_reason and step_reason not in reasons:
                reasons.append(step_reason)

    if reasons or plan.needs_confirmation or any(s.sensitive for s in plan.steps):
        plan.needs_confirmation = True
        if not plan.confirmation_reason:
            plan.confirmation_reason = reasons[0] if reasons else "This action may modify data or perform an irreversible operation."

    return plan


ARGUMENTS = {
    "open_url": {"url"}, "new_tab": {"url"}, "switch_tab": {"index"},
    "close_tab": {"index"}, "search": {"query", "engine"}, "click": {"selector"},
    "type_text": {"selector", "text", "submit"}, "press_key": {"key"},
    "scroll": {"direction"}, "wait": {"ms"}, "extract_text": {"scope"},
}


def validate_steps(plan):
    from . import network
    from .config import MAX_STEPS

    if len(plan.steps) > min(MAX_STEPS, 30):
        raise ValueError("Too many steps")
    for step in plan.steps:
        action, args = step.action.value, step.args
        if args.keys() - ARGUMENTS.get(action, set()):
            raise ValueError("Unexpected argument")
        required = {"open_url": "url", "search": "query", "click": "selector",
                    "type_text": "text", "press_key": "key", "switch_tab": "index"}
        if action in required and required[action] not in args:
            raise ValueError("Missing argument")
        for key, value in args.items():
            if key in ("index", "ms"):
                valid = type(value) is int and 0 <= value <= (11 if key == "index" else 5000)
            elif key == "submit":
                valid = type(value) is bool
            else:
                valid = isinstance(value, str) and 0 < len(value.strip()) and len(value) <= 2000
            if not valid:
                raise ValueError("Invalid argument")
        if "url" in args and not network.approved(args["url"]):
            raise ValueError("Destination denied")
        if "key" in args and args["key"] not in ("Enter", "Tab", "Escape", "Space", "ArrowUp", "ArrowDown", "Backspace"):
            raise ValueError("Unsupported key")
