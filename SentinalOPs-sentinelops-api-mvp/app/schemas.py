from pydantic import BaseModel, Field
from typing import List

class LogEntry(BaseModel):
    message: str = Field(min_length=1, max_length=4000)

class IncidentInput(BaseModel):
    service_id: str = Field(min_length=1, max_length=120)
    error_rate: float = Field(default=0.0, ge=0.0, le=1.0)
    logs: List[LogEntry] = Field(default_factory=list, max_length=1000)
