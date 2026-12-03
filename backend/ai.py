import os

from anthropic import AsyncAnthropic

from core import db

DEFAULT_MODEL = "claude-sonnet-5-5"
_client: AsyncAnthropic | None = None


def _anthropic() -> AsyncAnthropic:
    global _client
    if _client is None:
        _client = AsyncAnthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    return _client


def model_name() -> str:
    return os.environ.get("LLM_MODEL") or DEFAULT_MODEL


def model_label() -> str:
    """ai_feedbacks.model に保存する表記（従来の provider/model 形式を維持）"""
    return f"anthropic/{model_name()}"


async def system_prompt_for(course: dict) -> str:
    doc = await db.ai_prompts.find_one({"id": "default"}, {"_id": 0})
    base = doc["system_prompt"] if doc else ""
    if course.get("ai_prompt"):
        base += "\n\n【この講座での追加指示】\n" + course["ai_prompt"]
    return base


def build_user_message(course: dict, persona: dict | None, question: dict, text: str) -> str:
    return (
        f"講座：{course['title']}\n"
        f"対象となるメンバーの状態：{persona['text'] if persona else ''}\n"
        f"キーワード：{' '.join('#' + k for k in course.get('keywords', []))}\n"
        f"問い：{question['text']}\n\n"
        f"メンバーの考え：\n{text}"
    )


async def stream_feedback(system: str, message: str, session_id: str):
    # session_id は呼び出し側との互換のため残している（1回ごとに独立したやり取りなので会話履歴は持たない）
    async with _anthropic().messages.stream(
        model=model_name(),
        max_tokens=int(os.environ.get("LLM_MAX_TOKENS", "2000")),
        system=system,
        messages=[{"role": "user", "content": message}],
    ) as stream:
        async for text in stream.text_stream:
            yield text
