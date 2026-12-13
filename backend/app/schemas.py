from pydantic import BaseModel, Field


class RegisterIn(BaseModel):
    fullName: str = Field(min_length=2, max_length=80)
    email: str
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: str
    fullName: str
    email: str
    createdAt: str
    role: str = "user"


class SessionOut(BaseModel):
    token: str
    user: UserOut


class FolderIn(BaseModel):
    name: str = Field(min_length=1, max_length=48)
    parentId: str | None = None


class FolderOut(BaseModel):
    id: str
    userId: str
    name: str
    parentId: str | None
    createdAt: str


class FileOut(BaseModel):
    id: str
    userId: str
    folderId: str | None
    folderName: str
    fileName: str
    mimeType: str
    category: str
    sizeBytes: int
    sha256: str
    telegramFileId: str
    telegramMessageId: int
    telegramChannelRef: str
    storageMode: str
    uploadedAt: str
    isOrphan: bool
    uploadStatus: str = "stored"
    duplicateOf: str | None = None


class ActivityOut(BaseModel):
    id: str
    userId: str
    action: str
    targetName: str
    detail: str
    timestamp: str


class MoveIn(BaseModel):
    folderId: str | None = None
