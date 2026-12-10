'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Older development installations may already have this table from sync().
    const tables = await queryInterface.showAllTables();
    if (tables.some((table) => String(table) === 'Sessions')) return;
    await queryInterface.createTable('Sessions', {
      sid: { type: Sequelize.STRING(36), primaryKey: true },
      expires: { type: Sequelize.DATE },
      data: { type: Sequelize.TEXT },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false }
    });
    await queryInterface.addIndex('Sessions', ['expires']);
  },
  async down(queryInterface) {
    await queryInterface.dropTable('Sessions');
  }
};
