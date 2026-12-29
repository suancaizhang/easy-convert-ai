"""Non-deletable daily admission counters and fair deletion retries."""
from alembic import op
import sqlalchemy as sa

revision = '007'
down_revision = '006'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('ocr_daily_usage',
                    sa.Column('day', sa.Date(), primary_key=True),
                    sa.Column('admitted_tasks', sa.Integer(), nullable=False, server_default='0'))
    op.execute(sa.text("""INSERT INTO ocr_daily_usage(day, admitted_tasks)
        SELECT (created_at AT TIME ZONE 'UTC')::date, count(*) FROM tasks
        WHERE task_type = 'ocr_to_word' GROUP BY 1"""))
    op.add_column('file_deletions', sa.Column('attempts', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('file_deletions', sa.Column('next_attempt_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()))
    op.add_column('file_deletions', sa.Column('last_error', sa.String(64), nullable=True))
    op.create_index('ix_file_deletions_due', 'file_deletions', ['next_attempt_at', 'id'])
    op.add_column('tasks', sa.Column('execution_attempts', sa.Integer(), nullable=False, server_default='0'))


def downgrade():
    # A rollback would reintroduce budget bypass after deleting task history.
    if op.get_bind().scalar(sa.text('SELECT EXISTS (SELECT 1 FROM ocr_daily_usage WHERE admitted_tasks > 0)')):
        raise RuntimeError('Archive OCR daily usage before downgrading 007')
    op.drop_column('tasks', 'execution_attempts')
    op.drop_index('ix_file_deletions_due', table_name='file_deletions')
    for column in ['last_error', 'next_attempt_at', 'attempts']:
        op.drop_column('file_deletions', column)
    op.drop_table('ocr_daily_usage')
