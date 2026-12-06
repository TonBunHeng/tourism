import hmac
from typing import Optional
from fastapi import Header, HTTPException
from app.core.config import settings
from app.services.rag_service import rag_service, RAGService

def get_rag_service() -> RAGService:
    return rag_service

def require_internal_api_key(
    x_internal_api_key: Optional[str] = Header(default=None, alias="X-Internal-Api-Key"),
) -> None:
    """
    Guard for session management routes, which expose and modify every user's conversations.
    Only trusted servers holding INTERNAL_API_KEY may call them; with no key configured they
    are disabled (fail closed).
    """
    expected = (settings.INTERNAL_API_KEY or "").strip()
    if not expected:
        raise HTTPException(status_code=403, detail="Session management API is disabled.")
    provided = (x_internal_api_key or "").strip()
    if not provided or not hmac.compare_digest(provided.encode(), expected.encode()):
        raise HTTPException(status_code=401, detail="Invalid or missing internal API key.")
