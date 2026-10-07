import os

from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone

from core import db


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
    chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=session_id, system_message=system)
    chat = chat.with_model(os.environ["LLM_PROVIDER"], os.environ["LLM_MODEL"])
    async for ev in chat.stream_message(UserMessage(text=message)):
        if isinstance(ev, TextDelta):
            yield ev.content
        elif isinstance(ev, StreamDone):
            break
