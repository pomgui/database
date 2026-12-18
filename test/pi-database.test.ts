import { Logger, LogLevel } from 'sitka';
import { TestDatabase } from './helpers/TestDatabase';

describe(`pi-database`, () => {
  let db: TestDatabase;
  beforeEach(() => {
    db = new TestDatabase();
  });

  describe(`_parseNamedParams with '$' param prefix`, () => {
    beforeEach(() => {
      (db as any)._paramChar = '$';
    });

    test(`Simple replacement`, () => {
      const [sql, params] = db._parseNamedParams(`select 1 from table where one = :one and two = :two`, {
        one: 1,
        two: '2',
      });
      expect(sql).toBe(`select 1 from table where one = $1 and two = $2`);
      expect(params).toStrictEqual([1, '2']);
    });

    test(`Multiple reference`, () => {
      const [sql, params] = db._parseNamedParams(
        `
                select 1 from table where one = :one and two = :two and other = :one
            `,
        { one: 1, two: '2' },
      );
      expect(sql).toBe(`select 1 from table where one = $1 and two = $2 and other = $1`);
      expect(params).toStrictEqual([1, '2']);
    });

    test(`Multiple reference with arrays`, () => {
      const [sql, params] = db._parseNamedParams(
        `
                select 1 from table 
                where one = :one and two = :two 
                and other in (:arr)
                and field2 not in (:arr)
            `,
        { one: 1, two: '2', arr: [10, 20, 30, 40, 50] },
      );
      expect(sql.replace(/\s+/g, ' ')).toBe(
        `select 1 from table ` +
          'where one = $1 and two = $2 ' +
          'and other in ($3,$4,$5,$6,$7) ' +
          'and field2 not in ($3,$4,$5,$6,$7)',
      );
      expect(params).toStrictEqual([1, '2', 10, 20, 30, 40, 50]);
    });

    test(`Using escape`, () => {
      (db as any)._logger = Logger.getLogger({ level: LogLevel.DEBUG });
      const logger = (db as any)._logger as Logger;
      jest.spyOn(logger, 'debug');
      const [sql, params] = db._parseNamedParams(
        `
                select 1 from table where one = :one and two = :two and other = :one
            `,
        { one: 1, two: '2' },
      );
      expect(sql).toBe(`select 1 from table where one = $1 and two = $2 and other = $1`);
      expect(params).toStrictEqual([1, '2']);
      expect(logger.debug).toBeCalledWith('SQL> select 1 from table where one = 1 and two = 2 and other = 1');
    });
  });

  describe(`_parseNamedParams with postgres '::' cast`, () => {
    beforeEach(() => {
      (db as any)._paramChar = '$';
    });

    test(`Cast on column is preserved`, () => {
      const [sql, params] = db._parseNamedParams(`select col::text from table where one = :one`, { one: 1 });
      expect(sql).toBe(`select col::text from table where one = $1`);
      expect(params).toStrictEqual([1]);
    });

    test(`Cast on bind variable`, () => {
      const [sql, params] = db._parseNamedParams(`select 1 from table where one = :one::int and two = :two::text`, {
        one: 1,
        two: '2',
      });
      expect(sql).toBe(`select 1 from table where one = $1::int and two = $2::text`);
      expect(params).toStrictEqual([1, '2']);
    });

    test(`Cast on repeated bind variable`, () => {
      const [sql, params] = db._parseNamedParams(`select 1 from table where one = :one::int and other = :one`, {
        one: 1,
      });
      expect(sql).toBe(`select 1 from table where one = $1::int and other = $1`);
      expect(params).toStrictEqual([1]);
    });

    test(`Cast on array bind variable`, () => {
      const [sql, params] = db._parseNamedParams(`select 1 from table where id = any(:arr::int[])`, { arr: [10, 20] });
      expect(sql).toBe(`select 1 from table where id = any($1,$2::int[])`);
      expect(params).toStrictEqual([10, 20]);
    });

    test(`Cast without named params`, () => {
      const [sql, params] = db._parseNamedParams(`select now()::date`, {});
      expect(sql).toBe(`select now()::date`);
      expect(params).toStrictEqual([]);
    });

    test(`Cast does not warn about undefined params`, () => {
      (db as any)._logger = Logger.getLogger({ level: LogLevel.DEBUG });
      const logger = (db as any)._logger as Logger;
      jest.spyOn(logger, 'warn');
      db._parseNamedParams(`select col::text from table where one = :one`, { one: 1 });
      expect(logger.warn).not.toBeCalled();
    });
  });
});
