# database/__init__.py
# Makes 'database' a Python package.
# Teammates can import directly from the package:
#   from database import add_employee, mark_login, mark_logout, get_attendance, get_summary

from .database import (
    create_tables,
    add_employee,
    get_employee,
    get_all_employees,
    mark_login,
    mark_logout,
    get_attendance,
    update_employee,
    delete_employee,
    reset_database
)

__all__ = [
    "create_tables",
    "add_employee",
    "get_employee",
    "get_all_employees",
    "mark_login",
    "mark_logout",
    "get_attendance",
    "get_summary",
    "print_attendance",
    "print_summary",
]
