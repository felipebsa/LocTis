import os

from app.core.request_queue import RequestQueue
from app.database import Base, engine
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

#routers
from app.routes.landlord import router as landlord_router
from app.routes.service import router as service_router
from app.routes.property import router as property_router
from app.routes.client import router as client_router
from app.routes.contract import router as contract_router
from app.routes.note import router as note_router
from app.routes.excel import router as excel_router
from app.routes.payment import router as payment_router
from app.routes.dashboard import router as dashboard_router
from app.routes.tax import router as tax_router

#models
from app.models.landlord import  Landlord
from app.models.service import Service
from app.models.property import Property
from app.models.client import Client
from app.models.contract import Contract
from app.models.note import Note
from app.models.payment import Payment

app = FastAPI()

app.add_middleware(RequestQueue)

#settings Cors
origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# o provedor de hospedagem usa esta rota para saber se a API está no ar
@app.get("/health", tags=["health"])
def health():
    return {"status": "ok"}

#include routers
app.include_router(landlord_router)
app.include_router(service_router)
app.include_router(property_router)
app.include_router(client_router)
app.include_router(contract_router)
app.include_router(note_router)
app.include_router(excel_router)
app.include_router(payment_router)
app.include_router(dashboard_router)
app.include_router(tax_router)
