"""Farmer-owned orders. Prices are in whole rupees and fixed at checkout."""
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.core.auth import get_current_farmer
from app.db.mongodb import get_db
from app.repositories.orders import OrderRepository
from app.repositories.pagination import page_params

router = APIRouter(prefix="/orders")
PRICES = {"prod_1": 850, "prod_2": 320}
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]


class Delivery(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: Name
    phone: str = Field(pattern=r"^[6-9][0-9]{9}$")
    street: str = Field(min_length=5, max_length=180)
    city: Name
    state: Name
    pin: str = Field(pattern=r"^[1-9][0-9]{5}$")


class Checkout(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: str = Field(pattern=r"^[a-z0-9-]{10,64}$")
    delivery: Delivery
    items: dict[str, Annotated[int, Field(strict=True, ge=1, le=99)]] = Field(min_length=1, max_length=50)
    expected_total: int = Field(gt=0, strict=True)


def public_order(doc):
    return {"id": str(doc["_id"]), **{
        field: doc[field] for field in (
            "delivery", "items", "prices", "total", "created_at", "status", "payment"
        )
    }}


@router.post("")
async def place_order(payload: Checkout, farmer=Depends(get_current_farmer), db=Depends(get_db)):
    if payload.items.keys() - PRICES.keys():
        raise HTTPException(422, "Unknown product")
    prices = {key: PRICES[key] for key in payload.items}
    total = sum(prices[key] * count for key, count in payload.items.items())
    if payload.expected_total != total:
        raise HTTPException(409, "Order total changed")
    orders = OrderRepository(db, farmer["_id"])
    delivery = payload.delivery.model_dump()
    # A repeated submission returns the first receipt, including after a lost response.
    order = await orders.create_once(payload.request_id, {
        "items": payload.items, "prices": prices, "total": total, "delivery": delivery,
        "payment": "cash_on_delivery", "status": "placed", "created_at": datetime.now(timezone.utc),
    })
    if order["items"] != payload.items or order["delivery"] != delivery or order["total"] != total:
        raise HTTPException(409, "Checkout reference already used")
    return public_order(order)


@router.get("")
async def recent_orders(farmer=Depends(get_current_farmer), db=Depends(get_db)):
    cursor = OrderRepository(db, farmer["_id"]).recent()
    return [public_order(doc) async for doc in cursor]


@router.get("/page")
async def order_page(params=Depends(page_params), farmer=Depends(get_current_farmer), db=Depends(get_db)):
    return await OrderRepository(db, farmer["_id"]).page(params, public_order)
