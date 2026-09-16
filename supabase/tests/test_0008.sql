-- Tests for 0008: age gate = 4, class time 15:15-17:45.
do $$
declare v text;
begin
  select min_age_years::text into v from classes where name='孝二班';
  perform pg_temp.check('min_age_years is 4', v, '4');

  select value #>> '{}' into v from app_settings where key='class_start_time';
  perform pg_temp.check('class starts 15:15', v, '15:15');

  select value #>> '{}' into v from app_settings where key='class_end_time';
  perform pg_temp.check('class ends 17:45', v, '17:45');

  select value #>> '{}' into v from app_settings where key='min_enrolment_age';
  perform pg_temp.check('min_enrolment_age setting is 4', v, '4');
end $$;
