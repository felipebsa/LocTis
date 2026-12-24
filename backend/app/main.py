import os

from app.core.environment import PRODUCTION
from app.core.request_queue import RequestQueue
from app.database import Base, engine
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import DataError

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
from app.routes.board import router as board_router
from app.routes.shelf import router as shelf_router

#models
from app.models.landlord import  Landlord
from app.models.service import Service
from app.models.property import Property
from app.models.client import Client
from app.models.contract import Contract
from app.models.note import Note
from app.models.payment import Payment
from app.models.board import BoardColumn

# /docs ajuda a desenvolver; no ar, só mostraria a API inteira para quem passar
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None) if PRODUCTION else FastAPI()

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

# diz o campo e o motivo, sem devolver o valor recebido: infinito e NaN nem cabem em um JSON
@app.exception_handler(RequestValidationError)
def invalid_request(request, error):
    return JSONResponse({"detail": [{key: e[key] for key in ("type", "loc", "msg")} for e in error.errors()]}, 422)

# valor que não cabe na coluna, como um id com 20 dígitos
@app.exception_handler(DataError)
def invalid_data(request, error):
    return JSONResponse({"detail": "Invalid data"}, 422)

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
app.include_router(board_router)

app.include_router(shelf_router)
