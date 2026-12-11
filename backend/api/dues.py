"""/api/dues - Dues & Reminders: what's due this month, from schedules and Monthly Budget lines with a due date."""
from flask import Blueprint, jsonify, request

from ..errors import ApiError
from ..services import budget as budget_svc
from ..services import dues as svc

bp = Blueprint("dues", __name__)


@bp.get("/dues")
def overview():
    return jsonify(svc.overview())


@bp.post("/dues/reminders")
def add_reminder():
    """A reminder added on the page: saved as a Monthly Budget expense line with its due day."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("Send the form as JSON")
    budget_svc.add_reminder(data)
    return jsonify(svc.overview()), 201
