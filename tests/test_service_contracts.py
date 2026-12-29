"""Cross-process contracts. CI installs the API and worker test dependencies together."""
import os
from typing import get_args
import unittest

from sqlalchemy.dialects import postgresql


os.environ.setdefault("JWT_SECRET", "isolated-regression-test-only")


class ServiceContracts(unittest.TestCase):
    def test_worker_projection_matches_api_schema(self):
        from app.models import Base as Api
        from worker.models import Base as Worker

        def shape(column):
            return column.type.compile(dialect=postgresql.dialect()), column.nullable, column.primary_key

        for name, table in Worker.metadata.tables.items():
            columns = Api.metadata.tables[name].c
            if name == "tasks":
                self.assertEqual(set(table.c.keys()), set(columns.keys()))
            for column in table.c:
                with self.subTest(table=name, field=column.name):
                    self.assertEqual(shape(column), shape(columns[column.name]))

    @unittest.skipUnless(os.environ.get("TEST_DATABASE_URL"), "Disposable PostgreSQL required")
    def test_migrations_match_model_columns(self):
        from sqlalchemy import create_engine, inspect
        from sqlalchemy.engine import make_url
        from app.models import Base

        url = make_url(os.environ["TEST_DATABASE_URL"])
        self.assertTrue(url.get_backend_name() == "postgresql" and url.database.endswith(("_test", "_audit")))
        engine = create_engine(url)
        self.addCleanup(engine.dispose)
        schema = inspect(engine)
        for name, table in Base.metadata.tables.items():
            with self.subTest(table=name):
                self.assertEqual(
                    {c.name: (c.type.compile(engine.dialect), c.nullable) for c in table.c},
                    {c["name"]: (c["type"].compile(engine.dialect), c["nullable"]) for c in schema.get_columns(name)},
                )

    def test_admission_matches_converter_inputs_and_queue_routes(self):
        from app.task_service import INPUT_TYPES, OFFICE_TYPES, PARAMETER_MODELS, OcrParameters
        from app.task_types import TaskType
        from worker import config, tasks

        kinds = set(get_args(TaskType))
        self.assertEqual(kinds, set(INPUT_TYPES))
        self.assertEqual(kinds, set(tasks.CONVERTER_MAP))
        self.assertTrue(PARAMETER_MODELS.keys() <= kinds)
        self.assertEqual([t for t in kinds if t.startswith("ocr_")], ["ocr_to_word"])
        self.assertIs(PARAMETER_MODELS["ocr_to_word"], OcrParameters)
        self.assertEqual(OFFICE_TYPES, {key for key, inputs in INPUT_TYPES.items() if inputs & {"docx", "pptx", "xlsx"}})
        for name, cls in tasks.CONVERTER_MAP.items():
            with self.subTest(kind=name):
                formats = set(cls().input_formats)
                if "jpg" in formats:
                    formats.add("jpeg")
                self.assertEqual(formats, INPUT_TYPES[name])
        for handler, queue in ((tasks.convert_document, "default"), (tasks.convert_document_office, "office")):
            self.assertIn(queue, config.task_queues)
            self.assertEqual(config.task_routes[handler.name]["queue"], queue)

    def test_status_never_serializes_storage_or_ocr_internals(self):
        from app.routers.tasks import TaskStatusResponse
        self.assertEqual(set(TaskStatusResponse.model_fields), {
            "id", "task_type", "status", "error_code", "error_message",
            "progress", "progress_current", "progress_total",
        })
