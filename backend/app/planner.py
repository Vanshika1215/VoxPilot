import json
import re
from groq import Groq
from .config import groq_client, GROQ_MODEL, is_groq_configured
from .models import ActionType, Plan, Step
from .safety import detect_sensitive_reason, evaluate_plan_safety

SYSTEM_PROMPT = """You are VoxPilot, an intelligent JARVIS-like voice-controlled browser automation planner.
The user speaks in English, Hindi (Devanagari or Romanized), or Hinglish.

Convert the user's command into a strict JSON object matching this schema:
{
  "intent": "short snake_case or phrase describing intent",
  "language": "en" | "hi" | "hinglish",
  "reply": "short, natural, helpful JARVIS-style confirmation in the user's language (EN/HI/Hinglish)",
  "steps": [
    {
      "action": "open_url | new_tab | switch_tab | close_tab | list_tabs | search | click | type_text | press_key | extract_text | scroll | wait | go_back | go_forward | reload | summarize_page",
      "args": { ... },
      "description": "clear human-readable step description",
      "sensitive": false
    }
  ],
  "needs_confirmation": false,
  "confirmation_reason": ""
}

Action args specification:
- open_url: {"url": "https://..."}
- new_tab: {"url": "https://..."} (url optional)
- switch_tab: {"index": 0} (0-based tab index)
- close_tab: {"index": 0} (index optional; closes active tab if omitted)
- list_tabs: {}
- search: {"query": "...", "engine": "google|youtube|linkedin|github|wikipedia|amazon|duckduckgo|bing"}
  * For LinkedIn job search, use engine="linkedin" and query="software developer jobs".
  * For YouTube search ("YouTube kholo aur latest Java tutorials search karo"), a single search step with engine="youtube" and query="latest Java tutorials" opens YouTube search results directly!
- click: {"selector": "CSS selector or visible button/link text"}
- type_text: {"selector": "CSS selector or placeholder/label", "text": "...", "submit": false}
- press_key: {"key": "Enter|Escape|PageDown|PageUp|Tab"}
- extract_text: {"scope": "body|main|article"}
- scroll: {"direction": "down|up|top|bottom"}
- wait: {"ms": 1500}
- go_back: {}
- go_forward: {}
- reload: {}
- summarize_page: {}

Safety rules:
- Set needs_confirmation=true and step.sensitive=true ONLY for irreversible/sensitive actions:
  sending emails/messages, submitting forms, applying for jobs, making purchases/payments, deleting data/accounts, or entering login credentials.
- Normal browsing, opening sites, searching (including searching jobs on LinkedIn), scrolling, tab management, and summarizing pages must have needs_confirmation=false.
- If the command is empty, meaningless gibberish, or impossible to interpret as a browser/assistant task, return intent="invalid_command", steps=[], and a helpful reply explaining what you can do.

Return ONLY valid JSON with no markdown fences."""

KNOWN_SITES: dict[str, str] = {
    "google": "https://www.google.com",
    "youtube": "https://www.youtube.com",
    "github": "https://github.com",
    "linkedin": "https://www.linkedin.com",
    "wikipedia": "https://en.wikipedia.org",
    "wiki": "https://en.wikipedia.org",
    "amazon": "https://www.amazon.in",
    "flipkart": "https://www.flipkart.com",
    "gmail": "https://mail.google.com",
    "twitter": "https://x.com",
    "x": "https://x.com",
    "reddit": "https://www.reddit.com",
    "stackoverflow": "https://stackoverflow.com",
    "stack overflow": "https://stackoverflow.com",
    "chatgpt": "https://chatgpt.com",
    "bing": "https://www.bing.com",
    "duckduckgo": "https://duckduckgo.com",
    "news": "https://news.google.com",
}

HINDI_HINGLISH_MARKERS = {
    "kholo", "karo", "batao", "par", "pe", "aur", "chalu", "band", "niche", "upar",
    "wapas", "jao", "dhundo", "khojo", "likho", "dabao", "bhejo", "kharido", "naya",
    "is", "ka", "ki", "ke", "mein", "me", "se", "ko", "kya", "hai", "webpage", "saransh",
    "खोलो", "करो", "बताओ", "पर", "और", "बंद", "नीचे", "ऊपर", "वापस", "जाओ", "ढूंढो",
}

_client: Groq | None = None


def get_client() -> Groq:
    global _client
    if _client is None:
        _client = groq_client()
    return _client


def detect_language(text: str, hint: str = "auto") -> str:
    if hint in ("en", "hi", "hinglish"):
        return hint
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"
    words = set(re.findall(r"[a-zA-Z]+", text.lower()))
    if words & HINDI_HINGLISH_MARKERS:
        return "hi"
    return "en"


def _clean_json_text(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _parse_plan_payload(data: dict, planner_mode: str, original_text: str) -> Plan:
    raw_steps = data.get("steps", []) or []
    if not isinstance(raw_steps, list):
        raise ValueError("Invalid steps")
    valid_steps: list[Step] = []
    allowed_actions = {a.value for a in ActionType}

    for item in raw_steps:
        if not isinstance(item, dict) or not isinstance(item.get("args", {}), dict):
            raise ValueError("Invalid step")
        action_name = str(item.get("action", "")).strip()
        if action_name not in allowed_actions:
            raise ValueError("Unsupported action")
        valid_steps.append(
            Step(
                action=ActionType(action_name),
                args=item.get("args") if isinstance(item.get("args"), dict) else {},
                description=str(item.get("description", "")),
                sensitive=bool(item.get("sensitive", False)),
            )
        )

    plan_obj = Plan(
        intent=str(data.get("intent", "browser_task")),
        language=str(data.get("language", detect_language(original_text))),
        reply=str(data.get("reply", "Executing your request.")),
        steps=valid_steps,
        needs_confirmation=bool(data.get("needs_confirmation", False)),
        confirmation_reason=str(data.get("confirmation_reason", "")),
        planner_mode=planner_mode,  # type: ignore[arg-type]
    )
    return evaluate_plan_safety(plan_obj, original_text)


def _extract_site_from_text(lower: str) -> tuple[str | None, str | None]:
    for name, url in KNOWN_SITES.items():
        if re.search(rf"\b{re.escape(name)}\b", lower):
            return name, url
    url_match = re.search(r"(https?://[^\s]+|\b[a-z0-9-]+\.(?:com|org|in|net|io|dev|ai|edu|gov)(?:/[^\s]*)?)", lower)
    if url_match:
        raw_url = url_match.group(1)
        if not raw_url.startswith("http"):
            raw_url = f"https://{raw_url}"
        return raw_url, raw_url
    return None, None


def _clean_search_query(query: str) -> str:
    q = query.strip(" .,!?\"'")
    # Remove trailing Hindi/Hinglish/English command verbs
    q = re.sub(r"\b(search\s+karo|search\s+karna|search\s+karein|dhundo|khojo|find\s+karo|karo|please|kar\s+do)\s*$", "", q, flags=re.I).strip(" .,!?")
    q = re.sub(r"^(?:ke\s+liye|for|about)\s+", "", q, flags=re.I).strip()
    return q


def fallback_plan(text: str, language: str = "auto", warning: str | None = None) -> Plan:
    """Multilingual EN/HI/Hinglish rule-based planner used when Groq is unavailable."""
    raw = (text or "").strip()
    lang = detect_language(raw, language)

    if not raw or len(raw) < 2 or not re.search(r"[a-zA-Z0-9\u0900-\u097F]", raw):
        reply = (
            "Kripya ek valid command dein, jaise 'Google kholo' ya 'Is webpage ka summary batao'."
            if lang == "hi"
            else "Please enter a valid command, such as 'Open Google' or 'Summarize this webpage'."
        )
        return Plan(
            intent="invalid_command",
            language=lang,
            reply=reply,
            steps=[],
            planner_mode="fallback",
            warnings=[warning] if warning else [],
        )

    lower = raw.lower()
    # Normalize common Devanagari keywords into Hinglish helpers for uniform matching
    normalized = (
        lower.replace("खोलो", "kholo")
        .replace("करो", "karo")
        .replace("बताओ", "batao")
        .replace("सारांश", "summary")
        .replace("ढूंढो", "search")
        .replace("खोजो", "search")
        .replace("बंद", "band")
        .replace("नीचे", "niche")
        .replace("ऊपर", "upar")
        .replace("वापस", "wapas")
        .replace("गूगल", "google")
        .replace("यूट्यूब", "youtube")
        .replace("गिटहब", "github")
        .replace("लिंक्डइन", "linkedin")
    )

    steps: list[Step] = []
    intent = "browser_task"
    reply = ""

    # 1. Check sensitive actions first so safety gate triggers accurately
    sensitive_reason = detect_sensitive_reason(normalized)
    if sensitive_reason:
        site_name, site_url = _extract_site_from_text(normalized)
        if re.search(r"\b(delete|remove|erase|hatao|mita)\b", normalized):
            steps.append(Step(action=ActionType.click, args={"selector": "Delete"}, description=f"Sensitive action: {raw}", sensitive=True))
            intent = "sensitive_delete"
        elif re.search(r"\b(send\s+email|email\s+bhejo|send\s+message|message\s+bhejo|mail\s+bhejo|bhejo|dm)\b", normalized):
            if site_url:
                steps.append(Step(action=ActionType.open_url, args={"url": site_url}, description=f"Open {site_name}"))
            steps.append(Step(action=ActionType.click, args={"selector": "Send"}, description=f"Sensitive action: {raw}", sensitive=True))
            intent = "sensitive_send_message"
        elif re.search(r"\b(apply|aavedan|submit\s+application)\b", normalized):
            steps.append(Step(action=ActionType.click, args={"selector": "Apply"}, description=f"Sensitive action: {raw}", sensitive=True))
            intent = "sensitive_job_apply"
        elif re.search(r"\b(buy|purchase|order|checkout|pay|kharido)\b", normalized):
            if site_url:
                steps.append(Step(action=ActionType.open_url, args={"url": site_url}, description=f"Open {site_name}"))
            steps.append(Step(action=ActionType.click, args={"selector": "Buy Now"}, description=f"Sensitive action: {raw}", sensitive=True))
            intent = "sensitive_purchase"
        else:
            steps.append(Step(action=ActionType.click, args={"selector": "Submit"}, description=f"Sensitive action: {raw}", sensitive=True))
            intent = "sensitive_action"

        reply = (
            "Yeh ek sensitive action hai. Aage badhne se pehle aapki confirmation chahiye."
            if lang == "hi"
            else "This is a sensitive action. Please confirm before I proceed."
        )
        p = Plan(
            intent=intent,
            language=lang,
            reply=reply,
            steps=steps,
            needs_confirmation=True,
            confirmation_reason=sensitive_reason,
            planner_mode="fallback",
            warnings=[warning] if warning else [],
        )
        return evaluate_plan_safety(p, raw)

    # 2. Summarize / Read current webpage
    if re.search(r"\b(summarize|summary|saransh|read\s+(?:this\s+)?(?:page|website|webpage)|kya\s+likha|batao)\b", normalized) and not re.search(r"\b(search|kholo|open)\b", normalized):
        intent = "summarize_page"
        steps.append(Step(action=ActionType.summarize_page, args={}, description="Extract and summarize the current webpage"))
        reply = "Is webpage ka summary nikaal raha hoon." if lang == "hi" else "Reading and summarizing the current webpage."

    # 3. Tab & navigation commands
    elif re.search(r"\b(new\s+tab|naya\s+tab)\b", normalized):
        _, site_url = _extract_site_from_text(normalized)
        intent = "new_tab"
        args = {"url": site_url} if site_url else {"url": "https://www.google.com"}
        steps.append(Step(action=ActionType.new_tab, args=args, description=f"Open new tab ({args['url']})"))
        reply = "Naya tab khol raha hoon." if lang == "hi" else "Opening a new tab."

    elif re.search(r"\b(close\s+tab|tab\s+band|band\s+karo)\b", normalized):
        intent = "close_tab"
        steps.append(Step(action=ActionType.close_tab, args={}, description="Close the current browser tab"))
        reply = "Current tab band kar raha hoon." if lang == "hi" else "Closing the current tab."

    elif re.search(r"\b(list\s+tabs|tabs\s+dikhao|kitne\s+tab)\b", normalized):
        intent = "list_tabs"
        steps.append(Step(action=ActionType.list_tabs, args={}, description="List open browser tabs"))
        reply = "Open tabs ki list nikaal raha hoon." if lang == "hi" else "Listing open browser tabs."

    elif re.search(r"\bswitch\s+tab(?:\s+to)?\s+(\d+)\b", normalized):
        m = re.search(r"\bswitch\s+tab(?:\s+to)?\s+(\d+)\b", normalized)
        idx = max(0, int(m.group(1)) - 1) if m else 0
        intent = "switch_tab"
        steps.append(Step(action=ActionType.switch_tab, args={"index": idx}, description=f"Switch to tab {idx + 1}"))
        reply = f"Tab {idx + 1} par switch kar raha hoon." if lang == "hi" else f"Switching to tab {idx + 1}."

    elif re.search(r"\b(scroll\s+down|niche\s+scroll|scroll\s+niche|page\s+niche)\b", normalized):
        intent = "scroll_down"
        steps.append(Step(action=ActionType.scroll, args={"direction": "down"}, description="Scroll down the page"))
        reply = "Page niche scroll kar raha hoon." if lang == "hi" else "Scrolling down."

    elif re.search(r"\b(scroll\s+up|upar\s+scroll|scroll\s+upar|page\s+upar)\b", normalized):
        intent = "scroll_up"
        steps.append(Step(action=ActionType.scroll, args={"direction": "up"}, description="Scroll up the page"))
        reply = "Page upar scroll kar raha hoon." if lang == "hi" else "Scrolling up."

    elif re.search(r"\b(go\s+back|back\s+jao|piche\s+jao|wapas\s+jao)\b", normalized):
        intent = "go_back"
        steps.append(Step(action=ActionType.go_back, args={}, description="Navigate back"))
        reply = "Pichle page par wapas ja raha hoon." if lang == "hi" else "Going back."

    elif re.search(r"\b(go\s+forward|aage\s+jao)\b", normalized):
        intent = "go_forward"
        steps.append(Step(action=ActionType.go_forward, args={}, description="Navigate forward"))
        reply = "Aage wale page par ja raha hoon." if lang == "hi" else "Going forward."

    elif re.search(r"\b(reload|refresh)\b", normalized):
        intent = "reload"
        steps.append(Step(action=ActionType.reload, args={}, description="Reload the current page"))
        reply = "Page refresh kar raha hoon." if lang == "hi" else "Reloading the current page."

    # 4. Search patterns (Hinglish & English)
    elif re.search(r"\b(search|dhundo|khojo|find|look\s+up)\b", normalized):
        engine = "google"
        for eng in ("youtube", "linkedin", "github", "wikipedia", "amazon", "duckduckgo", "bing", "google"):
            if re.search(rf"\b{eng}\b", normalized):
                engine = eng
                break

        query = ""
        patterns = [
            # "YouTube kholo aur latest Java tutorials search karo"
            r"\b(?:kholo|open)\s+(?:aur|and)\s+(.+?)\s+(?:search|dhundo|khojo|find)\b",
            # "Google par Python internships search karo"
            r"\b(?:par|pe|on|in)\s+(.+?)\s+(?:search|dhundo|khojo|find)\b",
            # "search Python internships on Google" / "search for Java tutorials on YouTube"
            r"\b(?:search(?:\s+for)?|find|look\s+up|dhundo|khojo)\s+(.+?)\s+(?:on|in|par|pe)\s+(?:google|youtube|linkedin|github|wikipedia|amazon|duckduckgo|bing)\b",
            # "search Python internships"
            r"\b(?:search(?:\s+for)?|find|look\s+up|dhundo|khojo)\s+(.+)",
        ]
        for pat in patterns:
            m = re.search(pat, raw, re.I)
            if m:
                query = _clean_search_query(m.group(1))
                if query:
                    break

        if not query:
            # Strip known site names and verbs
            stripped = re.sub(r"\b(open|kholo|aur|and|on|in|par|pe|search|for|karo|please|google|youtube|linkedin|github|wikipedia|amazon|bing|duckduckgo)\b", " ", raw, flags=re.I)
            query = _clean_search_query(stripped)

        if query:
            intent = f"search_{engine}"
            steps.append(
                Step(
                    action=ActionType.search,
                    args={"query": query, "engine": engine},
                    description=f"Search {engine.title()} for '{query}'",
                )
            )
            reply = (
                f"{engine.title()} par '{query}' search kar raha hoon."
                if lang == "hi"
                else f"Searching {engine.title()} for '{query}'."
            )
        else:
            site_name, site_url = _extract_site_from_text(normalized)
            if site_url:
                intent = "open_url"
                steps.append(Step(action=ActionType.open_url, args={"url": site_url}, description=f"Open {site_name}"))
                reply = f"{site_name} khol raha hoon." if lang == "hi" else f"Opening {site_name}."

    # 5. Click / Type commands
    elif re.search(r"^(?:click|tap|press|dabao)\s+(.+)", normalized):
        m = re.search(r"^(?:click|tap|press|dabao)\s+(?:on\s+)?(.+)", raw, re.I)
        target = m.group(1).strip() if m else ""
        if target:
            intent = "click"
            steps.append(Step(action=ActionType.click, args={"selector": target}, description=f"Click '{target}'"))
            reply = f"'{target}' par click kar raha hoon." if lang == "hi" else f"Clicking '{target}'."

    # 6. Open URL / Website ("Google kholo", "GitHub open karo", "Open youtube.com")
    else:
        site_name, site_url = _extract_site_from_text(normalized)
        if site_url:
            intent = "open_url"
            steps.append(Step(action=ActionType.open_url, args={"url": site_url}, description=f"Open {site_name}"))
            reply = f"{site_name.title() if site_name and not site_name.startswith('http') else site_url} khol raha hoon." if lang == "hi" else f"Opening {site_name}."
        elif re.search(r"\b(open|kholo|visit|go\s+to|navigate|launch|chalu\s+karo)\b", normalized):
            intent = "unknown_target"
            reply = (
                "Kaunsi website kholni hai? Kripya naam ya URL batayein, jaise 'Google kholo' ya 'GitHub open karo'."
                if lang == "hi"
                else "Which website should I open? Try 'Open Google' or 'Open github.com'."
            )
        else:
            intent = "unrecognized_command"
            reply = (
                "Mujhe yeh command samajh nahi aayi. Kripya 'Google kholo', 'YouTube par Java tutorials search karo', ya 'Is webpage ka summary batao' jaisa command dein."
                if lang == "hi"
                else "I didn't recognize that browser command. Try 'Open Google', 'Search Python internships on Google', or 'Summarize this page'."
            )

    plan_obj = Plan(
        intent=intent,
        language=lang,
        reply=reply,
        steps=steps,
        needs_confirmation=False,
        confirmation_reason="",
        planner_mode="fallback",
        warnings=[warning] if warning else [],
    )
    return evaluate_plan_safety(plan_obj, raw)


def plan(text: str, language: str = "auto") -> Plan:
    """Create a structured browser execution Plan from a user command."""
    raw = (text or "").strip()
    if not raw:
        return fallback_plan(raw, language=language)

    if not is_groq_configured():
        return fallback_plan(
            raw,
            language=language,
            warning="GROQ_API_KEY is not configured in backend/.env; using local multilingual fallback planner.",
        )

    try:
        client = get_client()
        resp = client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"Language preference: {language}\nUser command: {raw}"},
            ],
            temperature=0.1,
            response_format={"type": "json_object"},
            timeout=20.0,
        )
        content = resp.choices[0].message.content or "{}"
        data = json.loads(_clean_json_text(content))
        return _parse_plan_payload(data, planner_mode="groq", original_text=raw)
    except Exception as exc:
        return fallback_plan(
            raw,
            language=language,
            warning=f"Groq planner unavailable ({type(exc).__name__}); used local fallback planner.",
        )


def _extractive_summary(page_title: str, page_url: str, raw_text: str, language: str = "en") -> str:
    lines = [ln.strip() for ln in (raw_text or "").splitlines() if len(ln.strip()) > 35]
    # Deduplicate near-identical navigation lines while preserving order
    seen: set[str] = set()
    unique_lines: list[str] = []
    for ln in lines:
        key = ln.lower()[:80]
        if key not in seen:
            seen.add(key)
            unique_lines.append(ln)
        if len(unique_lines) >= 6:
            break

    if not unique_lines:
        if language == "hi":
            return f"Page '{page_title or page_url}' khula hai, lekin is par padhne layak text bahut kam hai."
        return f"Page '{page_title or page_url}' is open, but minimal readable body text was found."

    highlights = " ".join(unique_lines)[:900]
    if language == "hi":
        return f"Page '{page_title or page_url}' ka saransh: {highlights}"
    return f"Summary of '{page_title or page_url}': {highlights}"


def summarize_content(page_title: str, page_url: str, raw_text: str, language: str = "en") -> str:
    """Summarize extracted webpage text using Groq LLM with local extractive fallback."""
    snippet = (raw_text or "").strip()[:8000]
    if not snippet:
        return "No readable content found on the current page." if language != "hi" else "Is webpage par koi readable text nahi mila."

    if not is_groq_configured():
        return _extractive_summary(page_title, page_url, snippet, language)

    try:
        client = get_client()
        lang_instruction = (
            "Respond in clear, conversational Hindi/Hinglish (easy to speak aloud)."
            if language == "hi"
            else "Respond in clear, concise English (easy to speak aloud)."
        )
        resp = client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[
                {
                    "role": "system",
                    "content": f"You are VoxPilot. Summarize the webpage content concisely in 3-5 sentences suitable for speaking aloud. {lang_instruction}",
                },
                {
                    "role": "user",
                    "content": f"Title: {page_title}\nURL: {page_url}\n\nPage Text:\n{snippet}",
                },
            ],
            temperature=0.2,
            max_tokens=320,
            timeout=20.0,
        )
        summary = (resp.choices[0].message.content or "").strip()
        return summary or _extractive_summary(page_title, page_url, snippet, language)
    except Exception:
        return _extractive_summary(page_title, page_url, snippet, language)
