create table gw_gpt_conversation (
    id uuid primary key,
    emp_no varchar(20) not null references gw_emp(emp_no) on delete cascade,
    title varchar(80) not null,
    remote_id text not null unique,
    updated_at timestamptz not null default now()
);
create index gw_gpt_conversation_owner on gw_gpt_conversation(emp_no, updated_at desc);