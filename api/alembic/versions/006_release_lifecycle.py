"""Durable file deletion and sequential OCR chunk recovery."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '006'
down_revision = '005'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('tasks', sa.Column('ocr_jobs', postgresql.JSONB(), nullable=False, server_default='{}'))
    op.create_table('file_deletions',
                    sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
                    sa.Column('path', sa.Text(), nullable=False),
                    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False))
    # Old Worker versions did not maintain updated_at. Give existing terminal
    # records a full retention window instead of guessing their completion time.
    op.execute(sa.text("UPDATE tasks SET updated_at = now() WHERE status IN ('success', 'failed')"))


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT EXISTS (SELECT 1 FROM tasks WHERE ocr_jobs <> '{}'::jsonb)")):
        raise RuntimeError('Archive OCR chunk evidence before downgrading 006')
    if op.get_bind().scalar(sa.text('SELECT EXISTS (SELECT 1 FROM file_deletions)')):
        raise RuntimeError('Drain pending file deletions before downgrading 006')
    op.drop_table('file_deletions')
    op.drop_column('tasks', 'ocr_jobs')
