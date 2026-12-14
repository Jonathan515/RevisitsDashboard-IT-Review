const departmentCode = document.documentElement.dataset.department;
const siteDepartment = departmentCode === 'resale' ? {code:'resale',name:'Resale',path:'/resale'} :
  departmentCode === 'revisits' ? {code:'revisits',name:'Revisits',path:'/revisits'} :
    {code:'cancel',name:'Cancel Save',path:'/cancel-save'};
const departmentKey = key => siteDepartment.code === 'cancel' ? key : siteDepartment.code + ':' + key;
const departmentApi = path => siteDepartment.code === 'cancel' ? path : path + '?department=' + siteDepartment.code;
