-- Run once against the production database, after deploying the
-- fix/jwt-auth-and-money-precision change. Hibernate's ddl-auto=update does
-- not change existing column types, so expense.amount stays DOUBLE until this runs.
-- The app works either way; this makes stored amounts exact.
-- Back up the table first.

-- MySQL
ALTER TABLE expense MODIFY amount DECIMAL(12,2);

-- PostgreSQL (use this instead if the database is Postgres)
-- ALTER TABLE expense ALTER COLUMN amount TYPE NUMERIC(12,2) USING ROUND(amount::numeric, 2);
