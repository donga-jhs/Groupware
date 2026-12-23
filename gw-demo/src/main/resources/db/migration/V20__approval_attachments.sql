create table gw_approval_attachment (
    id bigint generated always as identity primary key,
    process_id varchar(64) not null,
    file_name varchar(255) not null,
    content bytea not null
);
create index gw_approval_attachment_process on gw_approval_attachment(process_id, id);
